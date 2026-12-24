"use client";

import * as React from "react";
import { Check, ChevronDown, Copy, ExternalLink, Pin } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { ChatMessageItem } from "../chat/types";
import { ChatCardsList } from "./chat-cards";
import { SafeMarkdown } from "./safe-markdown";

function SourcesToggle({ sources }: { sources: ChatMessageItem["sources"] }) {
  const t = useTranslations("assistant.message");
  const [open, setOpen] = React.useState(false);
  if (!sources || sources.length === 0) return null;
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        <span>{t("sourcesCount", { count: sources.length })}</span>
        <ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {sources.map((s, i) => (
            <li key={`${s.href}-${i}`}>
              <Link href={s.href} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-xs text-primary hover:underline">
                <span dir="auto">{s.label}</span>
                <ExternalLink className="size-2.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ChatMessageItemView({ message, onPin }: { message: ChatMessageItem; onPin?: (text: string) => void }) {
  const t = useTranslations("assistant.message");
  const format = useFormatter();
  const [copied, setCopied] = React.useState(false);
  const isUser = message.role === "user";

  async function handleCopy() {
    await navigator.clipboard.writeText(message.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}>
      <article className={cn("max-w-full rounded-card border px-3.5 py-2.5 sm:max-w-2xl", isUser ? "border-primary-border bg-primary-subtle text-foreground" : "border-border bg-surface text-foreground")}>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-medium">{t(isUser ? "you" : "assistantLabel")}</span>
          <div className="flex items-center gap-1">
            {message.isInterrupted ? <Badge tone="warning">{t("interrupted")}</Badge> : null}
            <time dateTime={message.createdAt} className="tabular-nums">{format.dateTime(new Date(message.createdAt), { hour: "2-digit", minute: "2-digit" })}</time>
            {onPin && message.content.trim() ? (
              <Button type="button" size="sm" variant="ghost" aria-label={t("pin")} onClick={() => onPin(message.content.slice(0, 200))} className="h-5 px-1">
                <Pin className="size-3" aria-hidden="true" />
              </Button>
            ) : null}
            {!isUser ? (
              <Button type="button" size="sm" variant="ghost" aria-label={t("copy")} onClick={handleCopy} className="h-5 px-1">
                {copied ? <Check className="size-3" aria-hidden="true" /> : <Copy className="size-3" aria-hidden="true" />}
              </Button>
            ) : null}
          </div>
        </div>
        {isUser ? <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{message.content}</p> : <SafeMarkdown content={message.content} />}
        <ChatCardsList cards={message.cardData} />
        <SourcesToggle sources={message.sources} />
      </article>
    </div>
  );
}
