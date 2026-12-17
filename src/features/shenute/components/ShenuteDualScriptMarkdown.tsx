import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cx } from "@/lib/classes";

import type { ReactNode } from "react";

const COPTIC_BASE_CLASS = "\\u03E2-\\u03EF\\u2C80-\\u2CFF";
const COPTIC_COMBINING_CLASS =
  "\\u0300-\\u036F\\u0483-\\u0489\\u2CEF-\\u2CF1\\uFE20-\\uFE2F";
const COPTIC_WORD_CLUSTER = `(?:[${COPTIC_BASE_CLASS}][${COPTIC_BASE_CLASS}${COPTIC_COMBINING_CLASS}•=†~⌈⌋-]*|\\u25CC[${COPTIC_COMBINING_CLASS}]+|[⳩⳨⳧⳾⁘])`;

const COPTIC_SCRIPT_RUN_REGEX = new RegExp(
  `(${COPTIC_WORD_CLUSTER}(?:(?:[ \\t]+|/)${COPTIC_WORD_CLUSTER})*)`,
  "g",
);

type DualScriptTextSegment = {
  isCoptic: boolean;
  text: string;
};

/**
 * Splits a plain text leaf into Latin/UI (`Manrope`) and Coptic (`Antinoou`)
 * runs while keeping combining jinkims, overbars, and morpheme markers attached
 * to their Coptic base glyphs in one shaping run.
 */
export function splitDualScriptText(text: string): DualScriptTextSegment[] {
  if (!text) {
    return [];
  }

  const parts = text.split(COPTIC_SCRIPT_RUN_REGEX);
  const segments: DualScriptTextSegment[] = [];

  parts.forEach((part, index) => {
    if (!part) {
      return;
    }

    segments.push({
      isCoptic: index % 2 === 1,
      text: part,
    });
  });

  return segments;
}

function wrapDirectCopticTextNodes(children: ReactNode): ReactNode {
  return React.Children.map(children, (child, childIndex) => {
    if (typeof child !== "string") {
      return child;
    }

    const segments = splitDualScriptText(child);
    if (segments.length <= 1 && !segments[0]?.isCoptic) {
      return child;
    }

    return segments.map((segment, segmentIndex) =>
      segment.isCoptic ? (
        <span
          key={`coptic-${childIndex}-${segmentIndex}`}
          className="font-coptic text-[1.08em]"
        >
          {segment.text}
        </span>
      ) : (
        <React.Fragment key={`latin-${childIndex}-${segmentIndex}`}>
          {segment.text}
        </React.Fragment>
      ),
    );
  });
}

function getLinkDecorationClass(isFloating: boolean, isUser: boolean) {
  if (isFloating) {
    return isUser
      ? "decoration-white/60 hover:decoration-white"
      : "decoration-accent/45 hover:decoration-accent";
  }

  return isUser
    ? "decoration-paper/60 hover:decoration-paper dark:decoration-ink/60 dark:hover:decoration-ink"
    : "decoration-line hover:decoration-coptic";
}

function getBlockquoteToneClass(isFloating: boolean, isUser: boolean) {
  if (!isUser) {
    return "border-line text-muted";
  }

  return isFloating
    ? "border-white/45 text-white/90"
    : "border-paper/45 text-paper/85 dark:border-ink/45 dark:text-ink/85";
}

function getInlineCodeToneClass(isFloating: boolean, isUser: boolean) {
  if (!isUser) {
    return "bg-elevated text-ink";
  }

  return isFloating
    ? "bg-white/15 text-white"
    : "bg-paper/15 text-paper dark:bg-ink/10 dark:text-ink";
}

type ShenuteDualScriptMarkdownProps = {
  role: "assistant" | "system" | "user";
  text: string;
  variant: "floating" | "workspace";
};

export function ShenuteDualScriptMarkdown({
  role,
  text,
  variant,
}: ShenuteDualScriptMarkdownProps) {
  if (!text) {
    return null;
  }

  const isUser = role === "user";
  const isFloating = variant === "floating";

  return (
    <div
      className={cx(
        "font-sans",
        isFloating
          ? "text-sm leading-6"
          : "text-[0.95rem] leading-7 md:text-base md:leading-7",
        isUser && !isFloating && "text-paper dark:text-ink",
        !isUser && !isFloating && "text-ink",
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, node: _node, ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noreferrer"
              className={cx(
                "break-words underline underline-offset-4",
                getLinkDecorationClass(isFloating, isUser),
              )}
            >
              {wrapDirectCopticTextNodes(children)}
            </a>
          ),
          blockquote: ({ children, node: _node, ...props }) => (
            <blockquote
              {...props}
              className={cx(
                "my-3 border-l-2 pl-3",
                getBlockquoteToneClass(isFloating, isUser),
              )}
            >
              {wrapDirectCopticTextNodes(children)}
            </blockquote>
          ),
          code: ({ className, children, node: _node, ...props }) => (
            <code
              className={cx(
                "break-words rounded px-1 py-0.5 text-[0.93em]",
                getInlineCodeToneClass(isFloating, isUser),
                className,
              )}
              {...props}
            >
              {wrapDirectCopticTextNodes(children)}
            </code>
          ),
          del: ({ children, node: _node, ...props }) => (
            <del {...props}>{wrapDirectCopticTextNodes(children)}</del>
          ),
          em: ({ children, node: _node, ...props }) => (
            <em {...props}>{wrapDirectCopticTextNodes(children)}</em>
          ),
          h1: ({ children, node: _node, ...props }) => (
            <h1 {...props} className="mb-2 mt-3 text-lg font-bold first:mt-0">
              {wrapDirectCopticTextNodes(children)}
            </h1>
          ),
          h2: ({ children, node: _node, ...props }) => (
            <h2 {...props} className="mb-2 mt-3 text-base font-bold first:mt-0">
              {wrapDirectCopticTextNodes(children)}
            </h2>
          ),
          h3: ({ children, node: _node, ...props }) => (
            <h3
              {...props}
              className="mb-1.5 mt-2.5 text-sm font-bold first:mt-0"
            >
              {wrapDirectCopticTextNodes(children)}
            </h3>
          ),
          li: ({ children, node: _node, ...props }) => (
            <li {...props} className="pl-1">
              {wrapDirectCopticTextNodes(children)}
            </li>
          ),
          ol: ({ node: _node, ...props }) => (
            <ol {...props} className="my-3 list-decimal space-y-1 pl-6" />
          ),
          p: ({ children, node: _node, ...props }) => (
            <p {...props} className="mb-3 break-words last:mb-0">
              {wrapDirectCopticTextNodes(children)}
            </p>
          ),
          pre: ({ node: _node, ...props }) => (
            <pre
              {...props}
              className="my-3 max-w-full overflow-x-auto rounded-lg border border-line bg-elevated p-3 text-sm leading-6"
            />
          ),
          strong: ({ children, node: _node, ...props }) => (
            <strong {...props}>{wrapDirectCopticTextNodes(children)}</strong>
          ),
          table: ({ node: _node, ...props }) => (
            <div className="my-3 max-w-full overflow-x-auto rounded-lg border border-line">
              <table
                {...props}
                className="w-full min-w-max border-collapse text-left text-sm"
              />
            </div>
          ),
          td: ({ children, node: _node, ...props }) => (
            <td {...props} className="border-t border-line px-3 py-2 align-top">
              {wrapDirectCopticTextNodes(children)}
            </td>
          ),
          th: ({ children, node: _node, ...props }) => (
            <th
              {...props}
              className="bg-elevated px-3 py-2 align-top font-semibold text-ink"
            >
              {wrapDirectCopticTextNodes(children)}
            </th>
          ),
          ul: ({ node: _node, ...props }) => (
            <ul {...props} className="my-3 list-disc space-y-1 pl-6" />
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
