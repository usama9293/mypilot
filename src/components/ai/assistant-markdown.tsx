"use client";

import { Fragment, useMemo } from "react";
import {
  type MarkdownBlock,
  type MarkdownInlineToken,
  parseMarkdownBlocks,
} from "@/lib/ai/markdown";

type AssistantMarkdownProps = {
  content: string;
  isStreaming?: boolean;
};

function renderInlineTokens(
  tokens: MarkdownInlineToken[],
  keyPrefix: string
): React.ReactNode {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.value}</Fragment>;
      case "bold":
        return (
          <strong key={key} className="font-semibold text-zinc-50">
            {renderInlineTokens(token.children, key)}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic text-zinc-200">
            {renderInlineTokens(token.children, key)}
          </em>
        );
      case "code":
        return (
          <code
            key={key}
            className="rounded-md border border-zinc-700/80 bg-[#0b0c0f] px-1.5 py-0.5 font-mono text-[12.5px] text-zinc-100"
          >
            {token.value}
          </code>
        );
      case "link":
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-400 underline decoration-sky-400/50 underline-offset-2 transition-colors hover:text-sky-300 hover:decoration-sky-300"
          >
            {token.label}
          </a>
        );
    }
  });
}

function renderBlock(block: MarkdownBlock, index: number): React.ReactNode {
  const key = `b-${index}`;

  switch (block.type) {
    case "heading": {
      if (block.level === 1) {
        return (
          <h1
            key={key}
            className="text-base font-semibold tracking-tight text-zinc-50"
          >
            {renderInlineTokens(block.children, key)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2
            key={key}
            className="text-[15px] font-semibold tracking-tight text-zinc-50"
          >
            {renderInlineTokens(block.children, key)}
          </h2>
        );
      }
      return (
        <h3
          key={key}
          className="text-sm font-semibold tracking-tight text-zinc-100"
        >
          {renderInlineTokens(block.children, key)}
        </h3>
      );
    }

    case "paragraph":
      return (
        <p key={key} className="leading-relaxed text-zinc-100 break-words">
          {block.lines.map((lineTokens, lineIdx) => (
            <Fragment key={`${key}-l-${lineIdx}`}>
              {lineIdx > 0 ? <br /> : null}
              {renderInlineTokens(lineTokens, `${key}-l-${lineIdx}`)}
            </Fragment>
          ))}
        </p>
      );

    case "unordered_list":
      return (
        <ul
          key={key}
          className="list-disc space-y-1.5 pl-5 leading-relaxed text-zinc-100 marker:text-zinc-400"
        >
          {block.items.map((itemTokens, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="break-words">
              {renderInlineTokens(itemTokens, `${key}-li-${itemIdx}`)}
            </li>
          ))}
        </ul>
      );

    case "ordered_list":
      return (
        <ol
          key={key}
          start={block.start}
          className="list-decimal space-y-1.5 pl-5 leading-relaxed text-zinc-100 marker:text-zinc-400"
        >
          {block.items.map((itemTokens, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="break-words">
              {renderInlineTokens(itemTokens, `${key}-li-${itemIdx}`)}
            </li>
          ))}
        </ol>
      );

    case "code_block":
      return (
        <div
          key={key}
          className="overflow-hidden rounded-xl border border-zinc-800 bg-[#0b0c0f]"
        >
          {block.language ? (
            <div className="border-b border-zinc-800/80 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {block.language}
            </div>
          ) : null}
          <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
            <code>{block.code}</code>
          </pre>
        </div>
      );
  }
}

export function AssistantMarkdown({
  content,
  isStreaming = false,
}: AssistantMarkdownProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className="space-y-3 text-sm">
      {blocks.map((block, index) => renderBlock(block, index))}
      {isStreaming ? (
        <span
          aria-hidden="true"
          className="inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-zinc-400 align-middle"
        />
      ) : null}
    </div>
  );
}
