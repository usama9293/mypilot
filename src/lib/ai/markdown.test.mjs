import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC_DIR = path.resolve(import.meta.dirname, "..", "..");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(SRC_DIR, `${specifier.slice(2)}.ts`);
      return nextResolve(pathToFileURL(target).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  isSafeMarkdownLinkUrl,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} = await import("@/lib/ai/markdown");

describe("Assistant Markdown parser", () => {
  it("parses headings (H1-H3), paragraphs, soft line breaks, and lists", () => {
    const md = [
      "# Daily Plan",
      "## Priorities",
      "### Notes",
      "",
      "Line one",
      "Line two with **bold**, *italic*, and `inline_code`.",
      "",
      "- First bullet",
      "- Second bullet with [Docs](https://nextjs.org/docs)",
      "",
      "1. Step one",
      "2. Step two",
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    assert.equal(blocks.length, 6);

    assert.equal(blocks[0].type, "heading");
    assert.equal(blocks[0].level, 1);
    assert.equal(blocks[1].type, "heading");
    assert.equal(blocks[1].level, 2);
    assert.equal(blocks[2].type, "heading");
    assert.equal(blocks[2].level, 3);

    assert.equal(blocks[3].type, "paragraph");
    assert.equal(blocks[3].lines.length, 2);
    assert.deepEqual(
      blocks[3].lines[1].map((t) => t.type),
      ["text", "bold", "text", "italic", "text", "code", "text"]
    );

    assert.equal(blocks[4].type, "unordered_list");
    assert.equal(blocks[4].items.length, 2);
    assert.deepEqual(blocks[4].items[1][1], {
      type: "link",
      label: "Docs",
      href: "https://nextjs.org/docs",
    });

    assert.equal(blocks[5].type, "ordered_list");
    assert.equal(blocks[5].start, 1);
    assert.equal(blocks[5].items.length, 2);
  });

  it("parses fenced code blocks and preserves intra-word underscores", () => {
    const md = [
      "Check `user_id` and finance_transactions_account_owner_fkey:",
      "",
      "```sql",
      "SELECT id FROM public.tasks;",
      "```",
    ].join("\n");

    const blocks = parseMarkdownBlocks(md);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].type, "paragraph");
    assert.equal(
      blocks[0].lines[0].some((t) => t.type === "italic"),
      false
    );

    assert.deepEqual(blocks[1], {
      type: "code_block",
      language: "sql",
      code: "SELECT id FROM public.tasks;",
    });
  });

  it("blocks unsafe link protocols and keeps raw HTML as plain text", () => {
    assert.equal(isSafeMarkdownLinkUrl("https://example.com/a"), true);
    assert.equal(isSafeMarkdownLinkUrl("http://example.com"), true);
    assert.equal(isSafeMarkdownLinkUrl("javascript:alert(1)"), false);
    assert.equal(isSafeMarkdownLinkUrl("data:text/html,<h1>x</h1>"), false);
    assert.equal(isSafeMarkdownLinkUrl("ftp://example.com/file"), false);

    const tokens = parseInlineMarkdown(
      "Click [bad](javascript:alert(1)) or <script>alert(1)</script>"
    );
    assert.equal(
      tokens.some((t) => t.type === "link"),
      false
    );
    assert.equal(tokens.length, 1);
    assert.equal(tokens[0].type, "text");
    assert.match(tokens[0].value, /<script>alert\(1\)<\/script>/);
  });

  it("handles incomplete Markdown gracefully during streaming", () => {
    const partial = [
      "## Summary",
      "Working on **incomplete bold and `unclosed code and [link](https://exam",
      "",
      "```ts",
      "const x = 1;",
    ].join("\n");

    const blocks = parseMarkdownBlocks(partial);
    assert.equal(blocks.length, 3);
    assert.equal(blocks[0].type, "heading");
    assert.equal(blocks[1].type, "paragraph");
    assert.deepEqual(blocks[2], {
      type: "code_block",
      language: "ts",
      code: "const x = 1;",
    });
  });
});
