"use client";

import * as React from "react";
import { AlertTriangle, History, RotateCcw, Send, Square, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { compactThreadNowAction, createChatThreadAction, deleteChatThreadAction, getThreadMessagesAction, renameChatThreadAction, updateThreadStudentAction } from "../chat/chat-actions";
import type { ChatMessageItem, ChatSourceLink, ChatStructuredCard, ChatThreadSummary } from "../chat/types";
import { ChatMessageItemView } from "./chat-message-item";
import { consumeChatUiStream } from "./chat-stream-helper";
import { ChatThreadSidebar } from "./chat-thread-sidebar";
import { ContextRingMeter } from "./context-ring-meter";

export interface AssistantPanelProps {
  initialThreads: ChatThreadSummary[]; initialMessages: ChatMessageItem[]; initialThreadId: string | null;
  memoryLimitTokens: number; aiConfigured: boolean; isTestAiProxy: boolean; chatPausedBudget?: boolean; compactLayout?: boolean;
}

function EmptySuggestions({ onPick }: { onPick: (text: string) => void }) {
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

function ChatStatusBanners(p: { isTestAiProxy: boolean; aiConfigured: boolean; chatPausedBudget?: boolean; errorKey: string | null }) {
  const t = useTranslations("assistant.banners");
  return (
    <div className="space-y-1.5 px-3 pt-2">
      {p.isTestAiProxy ? <div role="status" className="flex items-center gap-2 rounded-control border border-warning-border bg-warning-bg px-3 py-1.5 text-xs text-warning-fg"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("testAiWarning")}</span></div> : null}
      {!p.aiConfigured ? <div role="status" className="rounded-control border border-border bg-surface-subtle px-3 py-1.5 text-xs text-muted-foreground">{t("notConfigured")}</div> : null}
      {p.chatPausedBudget ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger-fg">{t("pausedBudget90")}</div> : null}
      {p.errorKey ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger-fg">{t.has(p.errorKey) ? t(p.errorKey) : t("genericError")}</div> : null}
    </div>
  );
}

function ChatComposerBar(p: { input: string; streaming: boolean; disabled: boolean; lastUserPrompt: string | null; usedTokens: number; limitTokens: number; compacting: boolean; justFolded: boolean; onChange: (v: string) => void; onSend: () => void; onStop: () => void; onRetry: () => void; onCompact: () => void }) {
  const t = useTranslations("assistant.composer");
  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!p.streaming && p.input.trim()) p.onSend(); }
  }
  return (
    <div className="space-y-2 border-t border-border bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ContextRingMeter usedTokens={p.usedTokens} limitTokens={p.limitTokens} compacting={p.compacting} justFolded={p.justFolded} disabled={p.streaming} onCompact={p.onCompact} />
        <div className="flex items-center gap-1.5">
          {p.lastUserPrompt && !p.streaming ? <Button type="button" size="sm" variant="ghost" onClick={p.onRetry}><RotateCcw className="size-3.5" aria-hidden="true" /><span>{t("retry")}</span></Button> : null}
          <span className="text-xs text-muted-foreground">{t("disclaimer")}</span>
        </div>
      </div>
      <div className="flex items-end gap-2">
        <textarea dir="auto" rows={2} value={p.input} onChange={(e) => p.onChange(e.target.value)} onKeyDown={handleKey} placeholder={t("placeholder")} aria-label={t("placeholder")} disabled={p.disabled} className="min-h-touch flex-1 resize-none rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        {p.streaming ? <Button type="button" variant="destructive" onClick={p.onStop} aria-label={t("stop")}><Square className="size-4" aria-hidden="true" /><span>{t("stop")}</span></Button> : <Button type="button" disabled={p.disabled || !p.input.trim()} onClick={p.onSend} aria-label={t("send")}><Send className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("send")}</span></Button>}
      </div>
    </div>
  );
}

function SummaryHeader({ summary, showFolded, onToggle }: { summary: string | null | undefined; showFolded: boolean; onToggle: () => void }) {
  const t = useTranslations("assistant.compaction");
  if (!summary) return null;
  return (
    <div className="rounded-control border border-border bg-surface-subtle p-2.5 text-xs text-muted-foreground">
      <div className="flex items-center justify-between gap-2"><span className="font-semibold text-foreground">{t("summaryTitle")}</span><button type="button" onClick={onToggle} className="inline-flex items-center gap-1 text-primary hover:underline"><History className="size-3" aria-hidden="true" /><span>{t(showFolded ? "hideOriginals" : "showOriginals")}</span></button></div>
      <p dir="auto" className="mt-1 whitespace-pre-wrap">{summary}</p>
    </div>
  );
}

function makeTurnPair(tid: string, asstId: string, text: string): ChatMessageItem[] {
  const now = new Date().toISOString();
  return [
    { id: `tmp-u-${Date.now()}`, threadId: tid, role: "user", content: text, toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: now },
    { id: asstId, threadId: tid, role: "assistant", content: "", toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: now },
  ];
}

function StudentContextChip({ thread, onClear }: { thread: ChatThreadSummary | null; onClear: () => void }) {
  const t = useTranslations("assistant");
  if (!thread?.studentName) return null;
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs">
      <Badge tone="info"><span>{thread.studentName}</span><button type="button" aria-label={t("removeStudentChip")} onClick={onClear} className="ms-1"><X className="size-3" aria-hidden="true" /></button></Badge>
    </div>
  );
}

async function runChatTurnFetch(p: { tid: string; text: string; locale: AppLocale; asstId: string; ctrl: AbortController; setMessages: React.Dispatch<React.SetStateAction<ChatMessageItem[]>>; setActiveTool: React.Dispatch<React.SetStateAction<string | null>>; setErrorKey: React.Dispatch<React.SetStateAction<string | null>> }) {
  try {
    const res = await fetch("/api/assistant/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ threadId: p.tid, text: p.text, locale: p.locale }), signal: p.ctrl.signal });
    if (!res.ok) { const j = await res.json().catch(() => ({})); p.setErrorKey(j.errorKey ?? "genericError"); p.setMessages((prev) => prev.filter((m) => m.id !== p.asstId)); return; }
    await consumeChatUiStream(res, {
      onTextDelta: (delta) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, content: m.content + delta } : m))),
      onToolStatus: (toolName, status) => p.setActiveTool(status === "running" ? toolName : null),
      onSources: (sources: ChatSourceLink[]) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, sources } : m))),
      onCards: (cards: ChatStructuredCard[]) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, cardData: cards } : m))),
    });
  } catch {
    if (p.ctrl.signal.aborted) p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, isInterrupted: true } : m)));
    else p.setErrorKey("genericError");
  }
}

function useAssistantChatState(p: AssistantPanelProps) {
  const t = useTranslations("assistant");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [threads, setThreads] = React.useState(p.initialThreads);
  const [activeId, setActiveId] = React.useState<string | null>(p.initialThreadId);
  const [messages, setMessages] = React.useState(p.initialMessages);
  const [search, setSearch] = React.useState("");
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [activeTool, setActiveTool] = React.useState<string | null>(null);
  const [compacting, setCompacting] = React.useState(false);
  const [justFolded, setJustFolded] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  async function sendText(rawText: string) {
    const text = rawText.trim(); if (!text || streaming) return;
    setErrorKey(null); setStreaming(true); setInput("");
    let tid = activeId;
    if (!tid) { const r = await createChatThreadAction({ locale }); if (!r.thread) { setErrorKey(r.errorKey ?? "genericError"); return setStreaming(false); } setThreads((prev) => [r.thread!, ...prev]); setActiveId(r.thread.id); tid = r.thread.id; }
    const asstId = `tmp-a-${Date.now()}`; setMessages((prev) => [...prev, ...makeTurnPair(tid!, asstId, text)]);
    const ctrl = new AbortController(); abortRef.current = ctrl;
    await runChatTurnFetch({ tid, text, locale, asstId, ctrl, setMessages, setActiveTool, setErrorKey });
    abortRef.current = null; setActiveTool(null); setStreaming(false);
  }

  async function handleCompact() {
    if (!activeId) return; setCompacting(true);
    const res = await compactThreadNowAction({ threadId: activeId, locale }); setCompacting(false);
    if (res.result && !res.result.skipped) { setJustFolded(true); setTimeout(() => setJustFolded(false), 1200); setThreads((prev) => prev.map((th) => (th.id === activeId ? { ...th, summary: res.result!.summary, contextTokens: res.result!.tokensAfter } : th))); toast({ title: t("compaction.doneToast", { count: res.result.foldedCount }), tone: "success" }); }
  }

  return { locale, threads, setThreads, activeId, setActiveId, messages, setMessages, search, setSearch, input, setInput, streaming, activeTool, compacting, justFolded, errorKey, setErrorKey, abortRef, sendText, handleCompact };
}

function ChatSidebarSlot({ compact, st }: { compact?: boolean; st: ReturnType<typeof useAssistantChatState> }) {
  if (compact) return null;
  const filtered = st.search.trim() ? st.threads.filter((th) => th.title.toLowerCase().includes(st.search.toLowerCase())) : st.threads;
  return (
    <ChatThreadSidebar
      threads={filtered} activeId={st.activeId} search={st.search} onSearch={st.setSearch}
      onNew={async () => { const r = await createChatThreadAction({ locale: st.locale }); if (r.thread) { st.setThreads((prev) => [r.thread!, ...prev]); st.setActiveId(r.thread.id); st.setMessages([]); } }}
      onSelect={async (id) => { st.setActiveId(id); st.setErrorKey(null); const r = await getThreadMessagesAction({ threadId: id, locale: st.locale }); if (r.messages) st.setMessages(r.messages); }}
      onRename={async (id, title) => { await renameChatThreadAction({ threadId: id, title, locale: st.locale }); st.setThreads((prev) => prev.map((th) => (th.id === id ? { ...th, title } : th))); }}
      onDelete={async (id) => { await deleteChatThreadAction({ threadId: id, locale: st.locale }); st.setThreads((prev) => prev.filter((th) => th.id !== id)); if (st.activeId === id) { st.setActiveId(null); st.setMessages([]); } }}
    />
  );
}

function MessageScrollArea({ messages, summary, activeTool, onPick }: { messages: ChatMessageItem[]; summary?: string | null; activeTool: string | null; onPick: (t: string) => void }) {
  const t = useTranslations("assistant");
  const [showFolded, setShowFolded] = React.useState(false);
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const stickRef = React.useRef(true);
  React.useEffect(() => { if (stickRef.current && scrollerRef.current) scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight; }, [messages, activeTool]);
  return (
    <div ref={scrollerRef} onScroll={(e) => { const el = e.currentTarget; stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }} className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
      <SummaryHeader summary={summary} showFolded={showFolded} onToggle={() => setShowFolded((v) => !v)} />
      {messages.length === 0 ? <EmptySuggestions onPick={onPick} /> : messages.map((m) => <ChatMessageItemView key={m.id} message={m} />)}
      {activeTool ? <p className="text-xs text-muted-foreground" role="status">{t("toolRunning", { tool: activeTool })}</p> : null}
    </div>
  );
}

export function AssistantChatPanel(p: AssistantPanelProps) {
  const st = useAssistantChatState(p);
  const activeThread = st.threads.find((th) => th.id === st.activeId) ?? null;
  const lastPrompt = [...st.messages].reverse().find((m) => m.role === "user")?.content ?? null;
  const rootCls = p.compactLayout ? "flex h-full flex-col bg-background" : "grid min-h-96 grid-cols-1 overflow-hidden rounded-card border border-border bg-background lg:grid-cols-4";
  const mainCls = p.compactLayout ? "flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-col lg:col-span-3";

  return (
    <div className={rootCls}>
      <ChatSidebarSlot compact={p.compactLayout} st={st} />
      <div className={mainCls}>
        <StudentContextChip thread={activeThread} onClear={async () => { if (!activeThread) return; await updateThreadStudentAction({ threadId: activeThread.id, studentId: null, locale: st.locale }); st.setThreads((prev) => prev.map((th) => (th.id === activeThread.id ? { ...th, studentId: null, studentName: null } : th))); }} />
        <ChatStatusBanners isTestAiProxy={p.isTestAiProxy} aiConfigured={p.aiConfigured} chatPausedBudget={p.chatPausedBudget} errorKey={st.errorKey} />
        <MessageScrollArea messages={st.messages} summary={activeThread?.summary} activeTool={st.activeTool} onPick={st.sendText} />
        <ChatComposerBar input={st.input} streaming={st.streaming} disabled={Boolean(p.chatPausedBudget) || !p.aiConfigured} lastUserPrompt={lastPrompt} usedTokens={activeThread?.contextTokens ?? 0} limitTokens={p.memoryLimitTokens} compacting={st.compacting} justFolded={st.justFolded} onChange={st.setInput} onSend={() => st.sendText(st.input)} onStop={() => st.abortRef.current?.abort()} onRetry={() => lastPrompt && st.sendText(lastPrompt)} onCompact={st.handleCompact} />
      </div>
    </div>
  );
}
