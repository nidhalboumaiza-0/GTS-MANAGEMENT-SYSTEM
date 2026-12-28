"use client";

import * as React from "react";
import { AlertTriangle, BarChart3, ChevronDown, ChevronUp, FileWarning, History, Mail, PanelLeft, Pin, RotateCcw, Scale, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChatMessageItem, ChatThreadSummary } from "../chat/types";
import { ChatMessageItemView } from "./chat-message-item";

export { ChatComposerBar } from "./chat-composer-bar";

const SUGGESTION_ITEMS = [
  { key: "s1", icon: FileWarning },
  { key: "s2", icon: BarChart3 },
  { key: "s3", icon: Mail },
  { key: "s4", icon: Scale },
] as const;

export function EmptySuggestions({ onPick }: { onPick: (text: string) => void }) {
  const t = useTranslations("assistant.suggestions");
  return (
    <div className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center gap-6 px-2 py-6 text-center sm:py-10">
      <div className="flex flex-col items-center gap-3">
        <div className="flex size-12 items-center justify-center rounded-2xl border border-primary-border bg-primary-subtle text-primary shadow-sm" aria-hidden="true">
          <Sparkles className="size-6" />
        </div>
        <h2 className="text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{t("greeting")}</h2>
        <p className="max-w-md text-balance text-sm text-muted-foreground">{t("heading")}</p>
      </div>
      <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTION_ITEMS.map(({ key, icon: Icon }) => {
          const text = t(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick(text)}
              className="group flex items-start gap-3 rounded-xl border border-border bg-surface p-3.5 text-start text-sm text-foreground transition-colors duration-fast hover:border-primary-border hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-muted-foreground transition-colors group-hover:bg-primary-subtle group-hover:text-primary" aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <span className="leading-snug">{text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ChatStatusBanners(p: {
  isTestAiProxy: boolean; aiConfigured: boolean; chatPausedBudget?: boolean;
  errorKey: string | null; onRetryError?: () => void;
}) {
  const t = useTranslations("assistant.banners");
  const tc = useTranslations("assistant.composer");
  if (!p.isTestAiProxy && p.aiConfigured && !p.chatPausedBudget && !p.errorKey) return null;
  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 space-y-1.5 px-4 pb-2 pt-2">
      {p.isTestAiProxy ? (
        <div role="status" className="inline-flex w-full items-center gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-1.5 text-xs text-warning-fg">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("testAiWarning")}</span>
        </div>
      ) : null}
      {!p.aiConfigured ? <div role="status" className="rounded-lg border border-border bg-surface-subtle px-3 py-1.5 text-xs text-muted-foreground">{t("notConfigured")}</div> : null}
      {p.chatPausedBudget ? <div role="alert" className="rounded-lg border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger-fg">{t("pausedBudget90")}</div> : null}
      {p.errorKey ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
          <span>{t.has(p.errorKey) ? t(p.errorKey) : t("genericError")}</span>
          {p.onRetryError ? (
            <Button type="button" size="sm" variant="outline" onClick={p.onRetryError} className="h-6 border-danger-border px-2 text-xs text-danger-fg hover:bg-surface">
              <RotateCcw className="size-3" aria-hidden="true" /><span>{tc("retry")}</span>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function SummaryHeader(p: {
  summary: string | null | undefined; foldedCount: number; tokensSaved: number | null;
  showFolded: boolean; onToggle: () => void;
}) {
  const t = useTranslations("assistant.compaction");
  if (!p.summary) return null;
  return (
    <div className="rounded-xl border border-border bg-surface-subtle/70 p-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">{t("summaryTitle")}</span>
          {p.foldedCount > 0 || p.tokensSaved ? <span className="tabular-nums text-muted-foreground">{t("foldedStats", { count: p.foldedCount, tokens: p.tokensSaved ?? 0 })}</span> : null}
        </div>
        <button type="button" onClick={p.onToggle} className="inline-flex items-center gap-1 text-primary hover:underline">
          <History className="size-3" aria-hidden="true" />
          <span>{t(p.showFolded ? "hideOriginals" : "showOriginals")}</span>
        </button>
      </div>
      <p dir="auto" className="mt-1.5 whitespace-pre-wrap leading-relaxed">{p.summary}</p>
    </div>
  );
}

function ChatTopBarTitle(p: { thread: ChatThreadSummary | null; compactLayout?: boolean; onClearStudent: () => void }) {
  const t = useTranslations("assistant");
  return (
    <>
      {!p.compactLayout ? <h1 className="shrink-0 text-sm font-semibold text-foreground">{t("pageTitle")}</h1> : null}
      {!p.compactLayout && p.thread?.title ? <span className="hidden text-muted-foreground sm:inline" aria-hidden="true">·</span> : null}
      {p.thread?.title ? <span dir="auto" className="hidden truncate text-sm text-muted-foreground sm:inline">{p.thread.title}</span> : null}
      {p.thread?.studentName ? (
        <Badge tone="info" className="shrink-0">
          <span className="truncate">{p.thread.studentName}</span>
          <button type="button" aria-label={t("removeStudentChip")} onClick={p.onClearStudent} className="ms-1">
            <X className="size-3" aria-hidden="true" />
          </button>
        </Badge>
      ) : null}
    </>
  );
}

export function ChatTopBar(p: {
  thread: ChatThreadSummary | null; compactLayout?: boolean; showThreadsToggle?: boolean;
  onToggleThreads?: () => void; onClearStudent: () => void; onTogglePins?: () => void; pinsCount?: number;
}) {
  const t = useTranslations("assistant");
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        {p.showThreadsToggle ? (
          <Button type="button" size="sm" variant="ghost" onClick={p.onToggleThreads} aria-label={t("threads.listButton")} title={t("threads.toggleSidebar")} className="h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground">
            <PanelLeft className="size-4" aria-hidden="true" />
            <span className={p.compactLayout ? "inline" : "inline lg:hidden"}>{t("threads.listButton")}</span>
          </Button>
        ) : null}
        <ChatTopBarTitle thread={p.thread} compactLayout={p.compactLayout} onClearStudent={p.onClearStudent} />
      </div>
      {p.onTogglePins ? (
        <Button type="button" size="sm" variant="ghost" onClick={p.onTogglePins} className="h-8 shrink-0 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground">
          <Pin className="size-3.5" aria-hidden="true" />
          <span>{t("pinned.addButton")}</span>
          {p.pinsCount && p.pinsCount > 0 ? <Badge tone="info" className="px-1.5 py-0 text-xs tabular-nums">{p.pinsCount}</Badge> : null}
        </Button>
      ) : null}
    </div>
  );
}

function resolveFoldView(messages: ChatMessageItem[], summaryUntilMessageId?: string | null, showFolded?: boolean) {
  const foldIdx = summaryUntilMessageId ? messages.findIndex((m) => m.id === summaryUntilMessageId) : -1;
  const foldedCount = foldIdx >= 0 ? foldIdx + 1 : 0;
  const visible = !showFolded && foldIdx >= 0 ? messages.slice(foldIdx + 1) : messages;
  return { foldIdx, foldedCount, visible };
}

function useSmartScroll(messages: ChatMessageItem[], activeTool: string | null, forceScrollSeq = 0) {
  const [scrolledUp, setScrolledUp] = React.useState(false);
  const elRef = React.useRef<HTMLDivElement | null>(null);
  const stickRef = React.useRef(true);
  const lastSeqRef = React.useRef(forceScrollSeq);

  React.useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (forceScrollSeq !== lastSeqRef.current) {
      lastSeqRef.current = forceScrollSeq;
      stickRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, activeTool, forceScrollSeq]);

  const handleScroll = React.useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    stickRef.current = nearBottom;
    setScrolledUp(!nearBottom);
  }, []);
  const jumpToBottom = React.useCallback(() => {
    stickRef.current = true;
    setScrolledUp(false);
    elRef.current?.scrollTo({ top: elRef.current.scrollHeight, behavior: "smooth" });
  }, []);
  const pauseAutoStick = React.useCallback(() => { stickRef.current = false; }, []);
  return [elRef, scrolledUp && messages.length > 0, handleScroll, jumpToBottom, pauseAutoStick] as const;
}

export function MessageScrollArea(p: {
  messages: ChatMessageItem[]; summary?: string | null; summaryUntilMessageId?: string | null;
  foldedTokensSaved: number | null; hasMore: boolean; loadingOlder: boolean; activeTool: string | null;
  forceScrollSeq?: number;
  onLoadOlder: () => void; onPick: (t: string) => void; onPin: (text: string) => void;
}) {
  const t = useTranslations("assistant");
  const tTools = useTranslations("assistant.toolLabels");
  const [showFolded, setShowFolded] = React.useState(false);
  const [elRef, showNewBtn, handleScroll, jumpToBottom, pauseAutoStick] = useSmartScroll(p.messages, p.activeTool, p.forceScrollSeq);
  const { foldIdx, foldedCount, visible } = resolveFoldView(p.messages, p.summaryUntilMessageId, showFolded);
  const toolLabel = p.activeTool && tTools.has(p.activeTool) ? tTools(p.activeTool) : p.activeTool;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={elRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className={cn("mx-auto max-w-3xl", visible.length === 0 ? "flex min-h-full flex-col" : "space-y-6")}>
          {p.hasMore && (!p.summary || showFolded) ? (
            <div className="flex justify-center">
              <Button type="button" size="sm" variant="outline" disabled={p.loadingOlder} onClick={() => { pauseAutoStick(); p.onLoadOlder(); }} className="h-7 gap-1 rounded-full text-xs">
                <ChevronUp className="size-3.5" aria-hidden="true" />
                <span>{p.loadingOlder ? t("loading") : t("compaction.loadOlder")}</span>
              </Button>
            </div>
          ) : null}
          <SummaryHeader summary={p.summary} foldedCount={foldedCount} tokensSaved={p.foldedTokensSaved} showFolded={showFolded} onToggle={() => { if (!showFolded && p.hasMore && foldIdx < 0) p.onLoadOlder(); setShowFolded((v) => !v); }} />
          {visible.length === 0 ? <EmptySuggestions onPick={p.onPick} /> : visible.map((m) => <ChatMessageItemView key={m.id} message={m} onPin={p.onPin} />)}
          {toolLabel ? (
            <div role="status" className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
              <span>{t("toolRunning", { tool: toolLabel })}</span>
            </div>
          ) : null}
        </div>
      </div>
      {showNewBtn ? (
        <Button type="button" size="sm" variant="outline" onClick={jumpToBottom} className="absolute start-1/2 bottom-3 -translate-x-1/2 gap-1 rounded-full border-border bg-surface shadow-md rtl:translate-x-1/2">
          <ChevronDown className="size-3.5" aria-hidden="true" />
          <span>{t("composer.newAnswer")}</span>
        </Button>
      ) : null}
    </div>
  );
}
