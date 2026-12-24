"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";

function isSafeHref(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const u = new URL(trimmed);
    return ["https:", "http:", "mailto:"].includes(u.protocol) ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * B9: Safe Markdown renderer — NEVER allows raw HTML, NEVER renders remote images,
 * and allows only https/http/mailto/relative links.
 */
export function SafeMarkdown({ content, className }: { content: string; className?: string }) {
  return (
    <div dir="auto" className={cn("space-y-2 text-sm leading-relaxed text-foreground", className)}>
      <ReactMarkdown
        skipHtml
        components={{
          img: () => null,
          a: ({ href, children }) => {
            const safe = isSafeHref(href);
            if (!safe) return <span>{children}</span>;
            const external = /^https?:/i.test(safe);
            return (
              <a
                href={safe}
                target={external ? "_blank" : undefined}
                rel={external ? "noopener noreferrer" : undefined}
                className="font-medium text-primary underline underline-offset-2 hover:text-primary-hover"
              >
                {children}
              </a>
            );
          },
          ul: ({ children }) => <ul className="list-disc space-y-1 ps-5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1 ps-5">{children}</ol>,
          p: ({ children }) => <p className="whitespace-pre-wrap break-words">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
          code: ({ children }) => <code dir="ltr" className="rounded bg-surface-subtle px-1 py-0.5 text-xs text-foreground">{children}</code>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
