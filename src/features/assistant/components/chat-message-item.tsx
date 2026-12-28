"use client";

import * as React from "react";
import { Check, ChevronDown, Copy, ExternalLink, Pin, Sparkles } from "lucide-react";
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
    <div className="mt-2.5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary-border hover:text-foreground">
        <span>{t("sourcesCount", { count: sources.length })}</span>
        <ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {sources.map((s, i) => (
            <li key={`${s.href}-${i}`}>
              <Link href={s.href} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs text-primary hover:underline">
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

function MessageActionRow(p: {
  message: ChatMessageItem;
  isUser: boolean;
  copied: boolean;
  onCopy: () => void;
  onPin?: (text: string) => void;
}) {
  const t = useTranslations("assistant.message");
  const format = useFormatter();
  const timeStr = format.dateTime(new Date(p.message.createdAt), { hour: "2-digit", minute: "2-digit" });
  return (
    <div
      className={cn(
        "mt-1.5 flex items-center gap-1 text-xs text-muted-foreground transition-opacity duration-fast",
        p.isUser ? "justify-end" : "justify-start",
        "opacity-80 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100",
      )}
    >
      {p.message.isInterrupted ? <Badge tone="warning">{t("interrupted")}</Badge> : null}
      {!p.isUser ? (
        <Button type="button" size="sm" variant="ghost" aria-label={t("copy")} onClick={p.onCopy} className="h-6 gap-1 px-1.5 text-xs text-muted-foreground hover:text-foreground">
          {p.copied ? <Check className="size-3.5 text-success" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
        </Button>
      ) : null}
      {p.onPin && p.message.content.trim() ? (
        <Button type="button" size="sm" variant="ghost" aria-label={t("pin")} onClick={() => p.onPin!(p.message.content.slice(0, 200))} className="h-6 gap-1 px-1.5 text-xs text-muted-foreground hover:text-foreground">
          <Pin className="size-3.5" aria-hidden="true" />
        </Button>
      ) : null}
      <time dateTime={p.message.createdAt} className="px-1 tabular-nums text-muted-foreground">{timeStr}</time>
    </div>
  );
}

export function ChatMessageItemView({ message, onPin }: { message: ChatMessageItem; onPin?: (text: string) => void }) {
  const t = useTranslations("assistant.message");
  const [copied, setCopied] = React.useState(false);
  const isUser = message.role === "user";

  async function handleCopy() {
    await navigator.clipboard.writeText(message.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  if (isUser) {
    return (
      <article className="group flex w-full flex-col items-end">
        <div className="max-w-full rounded-2xl bg-surface-subtle px-4 py-2.5 text-foreground sm:max-w-xl">
          <span className="sr-only">{t("you")}</span>
          <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</p>
        </div>
        <MessageActionRow message={message} isUser copied={copied} onCopy={handleCopy} onPin={onPin} />
      </article>
    );
  }

  return (
    <article className="group flex w-full items-start gap-3">
      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-primary-border bg-primary-subtle text-primary" aria-hidden="true">
        <Sparkles className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <span className="sr-only">{t("assistantLabel")}</span>
        <SafeMarkdown content={message.content} className="leading-7" />
        <ChatCardsList cards={message.cardData} />
        <SourcesToggle sources={message.sources} />
        <MessageActionRow message={message} isUser={false} copied={copied} onCopy={handleCopy} onPin={onPin} />
      </div>
    </article>
  );
}
