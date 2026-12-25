"use client";

import * as React from "react";
import { AlertTriangle, ChevronDown, ChevronUp, History, PanelLeft, RotateCcw, Send, Square, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChatMessageItem, ChatThreadSummary } from "../chat/types";
import { ChatMessageItemView } from "./chat-message-item";
import { ContextRingMeter } from "./context-ring-meter";
import { VoiceInputButton } from "./voice-input-button";

export function EmptySuggestions({ onPick }: { onPick: (text: string) => void }) {
  const t = useTranslations("assistant.suggestions");
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-4 py-10 text-center">
      <p className="text-sm text-muted-foreground">{t("heading")}</p>
      <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
        {[t("s1"), t("s2"), t("s3"), t("s4")].map((text) => (
          <button key={text} type="button" onClick={() => onPick(text)} className="rounded-card border border-border bg-surface p-3 text-start text-xs font-medium text-foreground transition-colors hover:border-primary-border hover:bg-primary-subtle">{text}</button>
        ))}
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
  return (
    <div className="space-y-1.5 px-3 pt-2">
      {p.isTestAiProxy ? <div role="status" className="flex items-center gap-2 rounded-control border border-warning-border bg-warning-bg px-3 py-1.5 text-xs text-warning-fg"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("testAiWarning")}</span></div> : null}
      {!p.aiConfigured ? <div role="status" className="rounded-control border border-border bg-surface-subtle px-3 py-1.5 text-xs text-muted-foreground">{t("notConfigured")}</div> : null}
      {p.chatPausedBudget ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger-fg">{t("pausedBudget90")}</div> : null}
      {p.errorKey ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger-fg">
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

function insertAtCursor(current: string, insertion: string, start: number | null, end: number | null): string {
  const s = start ?? current.length;
  const e = end ?? current.length;
  const before = current.slice(0, s);
  const after = current.slice(e);
  const sepBefore = before.length > 0 && !/\s$/.test(before) ? " " : "";
  const sepAfter = after.length > 0 && !/^\s/.test(after) ? " " : "";
  return `${before}${sepBefore}${insertion}${sepAfter}${after}`;
}

export function ChatComposerBar(p: {
  input: string; streaming: boolean; disabled: boolean; sttConfigured?: boolean; lastUserPrompt: string | null;
  usedTokens: number; limitTokens: number; compacting: boolean; justFolded: boolean;
  onChange: (v: string) => void; onSend: () => void; onStop: () => void; onRetry: () => void; onCompact: () => void;
}) {
  const t = useTranslations("assistant.composer");
  const tv = useTranslations("assistant.voice");
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const inputRef = React.useRef(p.input);
  React.useEffect(() => { inputRef.current = p.input; }, [p.input]);
  const [dictated, setDictated] = React.useState(false);

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!p.streaming && p.input.trim()) { setDictated(false); p.onSend(); }
    }
  };
  const { onChange } = p;
  const handleTranscript = React.useCallback((text: string) => {
    const el = textareaRef.current;
    // A3: Always insert into the CURRENT input text at the CURRENT cursor position.
    onChange(insertAtCursor(inputRef.current, text, el?.selectionStart ?? null, el?.selectionEnd ?? null));
    setDictated(true);
    el?.focus();
  }, [onChange]);

  return (
    <div className="space-y-2 border-t border-border bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ContextRingMeter usedTokens={p.usedTokens} limitTokens={p.limitTokens} compacting={p.compacting} justFolded={p.justFolded} disabled={p.streaming} onCompact={p.onCompact} />
        <div className="flex flex-wrap items-center gap-1.5">
          {p.lastUserPrompt && !p.streaming ? <Button type="button" size="sm" variant="ghost" onClick={p.onRetry}><RotateCcw className="size-3.5" aria-hidden="true" /><span>{t("retry")}</span></Button> : null}
          <span className="hidden text-xs text-muted-foreground sm:inline">{t("disclaimer")}</span>
        </div>
      </div>
      <VoiceInputButton sttConfigured={Boolean(p.sttConfigured)} disabled={p.streaming || p.disabled} onTranscript={handleTranscript} />
      {dictated ? <p className="text-xs text-warning-fg">{tv("verifyNote")}</p> : null}
      <div className="flex items-end gap-2">
        <textarea ref={textareaRef} dir="auto" rows={2} value={p.input} onChange={(e) => p.onChange(e.target.value)} onKeyDown={handleKey} placeholder={t("placeholder")} aria-label={t("placeholder")} disabled={p.disabled} className="min-h-touch flex-1 resize-none rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        {p.streaming ? (
          <Button type="button" variant="destructive" onClick={p.onStop} aria-label={t("stop")}><Square className="size-4" aria-hidden="true" /><span>{t("stop")}</span></Button>
        ) : (
          <Button type="button" disabled={p.disabled || !p.input.trim()} onClick={() => { setDictated(false); p.onSend(); }} aria-label={t("send")}><Send className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("send")}</span></Button>
        )}
      </div>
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
    <div className="rounded-control border border-border bg-surface-subtle p-2.5 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">{t("summaryTitle")}</span>
          {p.foldedCount > 0 || p.tokensSaved ? (
            <span className="tabular-nums text-muted-foreground">
              {t("foldedStats", { count: p.foldedCount, tokens: p.tokensSaved ?? 0 })}
            </span>
          ) : null}
        </div>
        <button type="button" onClick={p.onToggle} className="inline-flex items-center gap-1 text-primary hover:underline">
          <History className="size-3" aria-hidden="true" />
          <span>{t(p.showFolded ? "hideOriginals" : "showOriginals")}</span>
        </button>
      </div>
      <p dir="auto" className="mt-1 whitespace-pre-wrap">{p.summary}</p>
    </div>
  );
}

export function ChatTopBar(p: {
  thread: ChatThreadSummary | null; compactLayout?: boolean; showThreadsToggle?: boolean;
  onToggleThreads?: () => void; onClearStudent: () => void;
}) {
  const t = useTranslations("assistant");
  if (!p.thread?.studentName && !p.showThreadsToggle) return null;
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        {p.showThreadsToggle ? (
          <Button type="button" size="sm" variant="outline" onClick={p.onToggleThreads} className={p.compactLayout ? "h-7 gap-1 px-2 text-xs" : "h-7 gap-1 px-2 text-xs lg:hidden"}>
            <PanelLeft className="size-3.5" aria-hidden="true" />
            <span>{t("threads.listButton")}</span>
          </Button>
        ) : null}
        {p.thread?.studentName ? (
          <Badge tone="info">
            <span className="truncate">{p.thread.studentName}</span>
            <button type="button" aria-label={t("removeStudentChip")} onClick={p.onClearStudent} className="ms-1">
              <X className="size-3" aria-hidden="true" />
            </button>
          </Badge>
        ) : null}
      </div>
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
      <div ref={elRef} onScroll={handleScroll} className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
        {p.hasMore && (!p.summary || showFolded) ? (
          <div className="flex justify-center">
            <Button type="button" size="sm" variant="outline" disabled={p.loadingOlder} onClick={() => { pauseAutoStick(); p.onLoadOlder(); }} className="h-7 gap-1 text-xs">
              <ChevronUp className="size-3.5" aria-hidden="true" />
              <span>{p.loadingOlder ? t("loading") : t("compaction.loadOlder")}</span>
            </Button>
          </div>
        ) : null}
        <SummaryHeader summary={p.summary} foldedCount={foldedCount} tokensSaved={p.foldedTokensSaved} showFolded={showFolded} onToggle={() => { if (!showFolded && p.hasMore && foldIdx < 0) p.onLoadOlder(); setShowFolded((v) => !v); }} />
        {visible.length === 0 ? <EmptySuggestions onPick={p.onPick} /> : visible.map((m) => <ChatMessageItemView key={m.id} message={m} onPin={p.onPin} />)}
        {toolLabel ? <p className="text-xs text-muted-foreground" role="status">{t("toolRunning", { tool: toolLabel })}</p> : null}
      </div>
      {showNewBtn ? (
        <Button type="button" size="sm" onClick={jumpToBottom} className="absolute start-1/2 bottom-3 -translate-x-1/2 gap-1 rounded-full shadow-md rtl:translate-x-1/2">
          <ChevronDown className="size-3.5" aria-hidden="true" />
          <span>{t("composer.newAnswer")}</span>
        </Button>
      ) : null}
    </div>
  );
}
