export type MarkdownInlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; children: MarkdownInlineToken[] }
  | { type: "italic"; children: MarkdownInlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; children: MarkdownInlineToken[] }
  | { type: "paragraph"; lines: MarkdownInlineToken[][] }
  | { type: "unordered_list"; items: MarkdownInlineToken[][] }
  | { type: "ordered_list"; start: number; items: MarkdownInlineToken[][] }
  | { type: "code_block"; language: string | null; code: string };

export function isSafeMarkdownLinkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseInlineMarkdown(
  input: string,
  depth: number = 0
): MarkdownInlineToken[] {
  if (!input) {
    return [];
  }

  // Prevent excessive recursion on pathological input
  if (depth > 4) {
    return [{ type: "text", value: input }];
  }

  const tokens: MarkdownInlineToken[] = [];
  let i = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === "text") {
      prev.value += text;
    } else {
      tokens.push({ type: "text", value: text });
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // 1. Inline code: `...`
    if (ch === "`") {
      const end = input.indexOf("`", i + 1);
      if (end !== -1 && end > i + 1) {
        tokens.push({ type: "code", value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      pushText("`");
      i += 1;
      continue;
    }

    // 2. Link: [label](url)
    if (ch === "[") {
      const closeBracket = input.indexOf("]", i + 1);
      if (
        closeBracket !== -1 &&
        closeBracket + 1 < input.length &&
        input[closeBracket + 1] === "("
      ) {
        const closeParen = input.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          const label = input.slice(i + 1, closeBracket);
          const url = input.slice(closeBracket + 2, closeParen).trim();
          if (label.length > 0 && isSafeMarkdownLinkUrl(url)) {
            tokens.push({ type: "link", label, href: url });
            i = closeParen + 1;
            continue;
          }
        }
      }
      pushText("[");
      i += 1;
      continue;
    }

    // 3. Bold: **...** or __...__
    if (
      (ch === "*" && input[i + 1] === "*") ||
      (ch === "_" && input[i + 1] === "_")
    ) {
      const delimiter = ch + ch;
      const end = input.indexOf(delimiter, i + 2);
      if (end !== -1 && end > i + 2) {
        const inner = input.slice(i + 2, end);
        if (inner.trim().length > 0) {
          tokens.push({
            type: "bold",
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = end + 2;
          continue;
        }
      }
      pushText(delimiter);
      i += 2;
      continue;
    }

    // 4. Italic: *...* or _..._ (avoid matching underscores inside words like foo_bar_baz)
    if (ch === "*" || ch === "_") {
      const prevChar = i > 0 ? input[i - 1] : "";
      const nextChar = i + 1 < input.length ? input[i + 1] : "";
      const isIntraWordUnderscore =
        ch === "_" && /[a-zA-Z0-9]/.test(prevChar);

      if (!isIntraWordUnderscore && nextChar && nextChar !== " " && nextChar !== ch) {
        const end = input.indexOf(ch, i + 1);
        if (end !== -1 && end > i + 1) {
          const beforeEnd = input[end - 1];
          const afterEnd = end + 1 < input.length ? input[end + 1] : "";
          const closesIntraWord =
            ch === "_" && /[a-zA-Z0-9]/.test(afterEnd);

          if (beforeEnd !== " " && !closesIntraWord) {
            const inner = input.slice(i + 1, end);
            tokens.push({
              type: "italic",
              children: parseInlineMarkdown(inner, depth + 1),
            });
            i = end + 1;
            continue;
          }
        }
      }
      pushText(ch);
      i += 1;
      continue;
    }

    // Plain character
    pushText(ch);
    i += 1;
  }

  return tokens;
}

const HEADING_REGEX = /^(#{1,3})\s+(.+)$/;
const UNORDERED_LIST_REGEX = /^\s*[-*+]\s+(.+)$/;
const ORDERED_LIST_REGEX = /^\s*(\d+)\.\s+(.+)$/;
const FENCE_OPEN_REGEX = /^\s*```([a-zA-Z0-9_+-]*)\s*$/;
const FENCE_CLOSE_REGEX = /^\s*```\s*$/;

/**
 * Parses Markdown into a safe AST of blocks and inline tokens.
 * Never interprets raw HTML and tolerates incomplete blocks while streaming.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  if (!markdown) {
    return [];
  }

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (handles unclosed fences gracefully during streaming)
    const fenceMatch = FENCE_OPEN_REGEX.exec(line);
    if (fenceMatch) {
      const language = fenceMatch[1]?.trim() || null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE_CLOSE_REGEX.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && FENCE_CLOSE_REGEX.test(lines[i])) {
        i += 1;
      }
      blocks.push({
        type: "code_block",
        language,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // 2. Heading (H1–H3)
    const headingMatch = HEADING_REGEX.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        type: "heading",
        level,
        children: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // 3. Unordered list
    if (UNORDERED_LIST_REGEX.test(line)) {
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const match = UNORDERED_LIST_REGEX.exec(lines[i]);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1].trim()));
        i += 1;
      }
      blocks.push({ type: "unordered_list", items });
      continue;
    }

    // 4. Ordered list
    const orderedFirst = ORDERED_LIST_REGEX.exec(line);
    if (orderedFirst) {
      const start = Math.max(1, Number(orderedFirst[1]) || 1);
      const items: MarkdownInlineToken[][] = [];
      while (i < lines.length) {
        const match = ORDERED_LIST_REGEX.exec(lines[i]);
        if (!match) break;
        items.push(parseInlineMarkdown(match[2].trim()));
        i += 1;
      }
      blocks.push({ type: "ordered_list", start, items });
      continue;
    }

    // 5. Paragraph (collects consecutive non-blank, non-block lines as soft line breaks)
    const paragraphLines: MarkdownInlineToken[][] = [];
    while (i < lines.length) {
      const current = lines[i];
      if (
        current.trim().length === 0 ||
        FENCE_OPEN_REGEX.test(current) ||
        HEADING_REGEX.test(current) ||
        UNORDERED_LIST_REGEX.test(current) ||
        ORDERED_LIST_REGEX.test(current)
      ) {
        break;
      }
      paragraphLines.push(parseInlineMarkdown(current));
      i += 1;
    }

    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paragraphLines });
    }
  }

  return blocks;
}
