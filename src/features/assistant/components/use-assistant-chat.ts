"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import {
  compactThreadNowAction, createChatThreadAction, getThreadMessagesAction, loadOlderMessagesAction, updatePinnedFactsAction,
} from "../chat/chat-actions";
import type { ChatMessageItem, ChatSourceLink, ChatStructuredCard, ChatThreadSummary, PinnedFact } from "../chat/types";
import { consumeChatUiStream, type StreamMetaEvent } from "./chat-stream-helper";

export interface AssistantPanelProps {
  initialThreads: ChatThreadSummary[]; initialMessages: ChatMessageItem[]; initialHasMore?: boolean;
  initialThreadId: string | null; initialStudentId?: string | null;
  memoryLimitTokens: number; aiConfigured: boolean; sttConfigured?: boolean; isTestAiProxy: boolean;
  chatPausedBudget?: boolean; compactLayout?: boolean;
  onActiveThreadChange?: (threadId: string | null) => void;
}

function makeTurnPair(tid: string, asstId: string, text: string, retry: boolean): ChatMessageItem[] {
  const now = new Date().toISOString();
  const asst: ChatMessageItem = { id: asstId, threadId: tid, role: "assistant", content: "", toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: now };
  if (retry) return [asst];
  return [{ id: `tmp-u-${Date.now()}`, threadId: tid, role: "user", content: text, toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: now }, asst];
}

function applyCompactionMeta(th: ChatThreadSummary, meta: StreamMetaEvent): ChatThreadSummary {
  const c = meta.compaction;
  return {
    ...th, contextTokens: meta.contextTokens ?? th.contextTokens, title: meta.title || th.title,
    summary: c && !c.skipped ? c.summary : th.summary,
    summaryUntilMessageId: c && !c.skipped ? (c.summaryUntilMessageId ?? th.summaryUntilMessageId) : th.summaryUntilMessageId,
    pinned: c && !c.skipped && c.pinned ? c.pinned : th.pinned,
  };
}

async function runChatTurnFetch(p: {
  tid: string; text: string; locale: AppLocale; retry: boolean; idempotencyKey: string; asstId: string; ctrl: AbortController;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessageItem[]>>;
  setActiveTool: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorKey: React.Dispatch<React.SetStateAction<string | null>>;
  onMeta: (meta: StreamMetaEvent) => void;
}): Promise<{ needsReload: boolean }> {
  let sawError = false;
  try {
    const res = await fetch("/api/assistant/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId: p.tid, text: p.text, locale: p.locale, retry: p.retry, idempotencyKey: p.idempotencyKey }),
      signal: p.ctrl.signal,
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { errorKey?: string };
      p.setErrorKey(j.errorKey ?? "genericError");
      p.setMessages((prev) => prev.filter((m) => m.id !== p.asstId));
      return { needsReload: false };
    }
    await consumeChatUiStream(res, {
      onTextDelta: (delta) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, content: m.content + delta } : m))),
      onToolStatus: (toolName, status) => p.setActiveTool(status === "running" ? toolName : null),
      onSources: (sources: ChatSourceLink[]) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, sources } : m))),
      onCards: (cards: ChatStructuredCard[]) => p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, cardData: cards } : m))),
      onError: (errKey) => { sawError = true; p.setErrorKey(errKey); p.setMessages((prev) => prev.filter((m) => m.id !== p.asstId || m.content.trim().length > 0)); },
      onMeta: p.onMeta,
    });
    return { needsReload: sawError || p.ctrl.signal.aborted };
  } catch {
    if (p.ctrl.signal.aborted) { p.setMessages((prev) => prev.map((m) => (m.id === p.asstId ? { ...m, isInterrupted: true } : m))); return { needsReload: true }; }
    p.setErrorKey("genericError");
    p.setMessages((prev) => prev.filter((m) => m.id !== p.asstId || m.content.trim().length > 0));
    return { needsReload: true };
  }
}

function useChatCoreState(p: AssistantPanelProps) {
  const [threads, setThreads] = React.useState(p.initialThreads);
  const [activeId, setActiveIdRaw] = React.useState<string | null>(p.initialThreadId);
  const [messages, setMessages] = React.useState(p.initialMessages);
  const [hasMore, setHasMore] = React.useState(Boolean(p.initialHasMore));
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [foldedTokensSaved, setFoldedTokensSaved] = React.useState<number | null>(null);
  const [search, setSearch] = React.useState("");
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [activeTool, setActiveTool] = React.useState<string | null>(null);
  const [compacting, setCompacting] = React.useState(false);
  const [justFolded, setJustFolded] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen] = React.useState(false);
  const [forceScrollSeq, setForceScrollSeq] = React.useState(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const setActiveId = React.useCallback((id: string | null) => { setActiveIdRaw(id); p.onActiveThreadChange?.(id); }, [p]);
  const setAbortCtrl = React.useCallback((ctrl: AbortController | null) => { abortRef.current = ctrl; }, []);
  const stopStream = React.useCallback(() => { abortRef.current?.abort(); }, []);
  return { threads, setThreads, activeId, setActiveId, messages, setMessages, hasMore, setHasMore, loadingOlder, setLoadingOlder, foldedTokensSaved, setFoldedTokensSaved, search, setSearch, input, setInput, streaming, setStreaming, activeTool, setActiveTool, compacting, setCompacting, justFolded, setJustFolded, errorKey, setErrorKey, mobileListOpen, setMobileListOpen, forceScrollSeq, setForceScrollSeq, setAbortCtrl, stopStream };
}

function makeIdempotencyKey() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function applyCompactionFeedback(tid: string, meta: StreamMetaEvent, s: ReturnType<typeof useChatCoreState>, toast: ReturnType<typeof useToast>["toast"], t: ReturnType<typeof useTranslations>) {
  s.setThreads((prev) => prev.map((th) => (th.id === tid ? applyCompactionMeta(th, meta) : th)));
  if (meta.compaction && !meta.compaction.skipped) {
    s.setFoldedTokensSaved(meta.compaction.tokensSaved);
    s.setJustFolded(true);
    setTimeout(() => s.setJustFolded(false), 1200);
    toast({ title: t("compaction.doneToast", { count: meta.compaction.foldedCount }), tone: "success" });
  } else if (meta.compaction?.skipped === "failed") {
    toast({ title: t("compaction.failedToast"), tone: "danger" });
  }
}

export function useAssistantChatState(p: AssistantPanelProps) {
  const t = useTranslations("assistant");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const s = useChatCoreState(p);
  const ensureThread = async (): Promise<string | null> => {
    if (s.activeId) return s.activeId;
    const r = await createChatThreadAction({ locale, studentId: p.initialStudentId ?? null });
    if (!r.thread) { s.setErrorKey(r.errorKey ?? "genericError"); return null; }
    s.setThreads((prev) => [r.thread!, ...prev]); s.setActiveId(r.thread.id); return r.thread.id;
  };
  const reloadThread = async (tid: string) => {
    const r = await getThreadMessagesAction({ threadId: tid, locale });
    if (r.messages) { s.setMessages(r.messages); s.setHasMore(Boolean(r.hasMore)); }
    if (r.thread) s.setThreads((prev) => prev.map((th) => (th.id === tid ? r.thread! : th)));
  };
  const sendText = async (rawText: string, opts?: { retry?: boolean }) => {
    const text = rawText.trim(); if (!text || s.streaming) return;
    s.setErrorKey(null); s.setStreaming(true); if (!opts?.retry) s.setInput("");
    const tid = await ensureThread(); if (!tid) return s.setStreaming(false);
    const asstId = `tmp-a-${Date.now()}`; s.setMessages((prev) => [...prev, ...makeTurnPair(tid, asstId, text, Boolean(opts?.retry))]); s.setForceScrollSeq((n) => n + 1);
    const ctrl = new AbortController(); s.setAbortCtrl(ctrl);
    const outcome = await runChatTurnFetch({ tid, text, locale, retry: Boolean(opts?.retry), idempotencyKey: makeIdempotencyKey(), asstId, ctrl, setMessages: s.setMessages, setActiveTool: s.setActiveTool, setErrorKey: s.setErrorKey, onMeta: (m) => applyCompactionFeedback(tid, m, s, toast, t) });
    s.setAbortCtrl(null); s.setActiveTool(null); s.setStreaming(false);
    if (outcome.needsReload) setTimeout(() => { void reloadThread(tid); }, 450);
  };
  const handleCompact = async () => {
    if (!s.activeId) return; s.setCompacting(true);
    const res = await compactThreadNowAction({ threadId: s.activeId, locale }); s.setCompacting(false);
    if (!res.result || res.result.skipped === "failed") return toast({ title: t("compaction.failedToast"), tone: "danger" });
    if (!res.result.skipped) applyCompactionFeedback(s.activeId, { contextTokens: res.result.tokensAfter, compaction: res.result }, s, toast, t);
  };
  const handleLoadOlder = async () => {
    if (!s.activeId || s.loadingOlder || s.messages.length === 0) return; s.setLoadingOlder(true);
    const r = await loadOlderMessagesAction({ threadId: s.activeId, beforeCreatedAt: s.messages[0].createdAt, beforeId: s.messages[0].id, locale }); s.setLoadingOlder(false);
    if (r.messages?.length) { s.setMessages((prev) => [...r.messages!, ...prev]); s.setHasMore(Boolean(r.hasMore)); } else s.setHasMore(false);
  };
  const handleUpdatePins = async (next: PinnedFact[]) => {
    const tid = await ensureThread(); if (!tid) return;
    const res = await updatePinnedFactsAction({ threadId: tid, pinned: next, locale });
    if (res.errorKey) return toast({ title: t(`banners.${res.errorKey}`), tone: "danger" });
    s.setThreads((prev) => prev.map((th) => (th.id === tid ? { ...th, pinned: res.pinned ?? next } : th)));
  };
  const handlePinFromMessage = async (text: string) => {
    const tid = await ensureThread(); if (!tid) return;
    const current = s.threads.find((th) => th.id === tid)?.pinned ?? [];
    await handleUpdatePins([...current, { id: `pin-${Date.now()}`, label: t("pinned.kinds.note"), value: text.trim().slice(0, 200), kind: "note" }]);
  };
  return { locale, ...s, sendText, handleCompact, handleLoadOlder, handleUpdatePins, handlePinFromMessage };
}
