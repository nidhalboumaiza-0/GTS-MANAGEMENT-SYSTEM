"use client";

import * as React from "react";
import { createChatThreadAction, deleteChatThreadAction, getThreadMessagesAction, renameChatThreadAction, updateThreadStudentAction } from "../chat/chat-actions";
import { ChatComposerBar, ChatStatusBanners, ChatTopBar, MessageScrollArea } from "./assistant-chat-sections";
import { ChatThreadSidebar } from "./chat-thread-sidebar";
import { PinnedFactsBlock } from "./pinned-facts-block";
import { useAssistantChatState, type AssistantPanelProps } from "./use-assistant-chat";

export type { AssistantPanelProps };

function ChatSidebarSlot({ compact, st, studentId }: { compact?: boolean; st: ReturnType<typeof useAssistantChatState>; studentId?: string | null }) {
  const filtered = st.search.trim() ? st.threads.filter((th) => th.title.toLowerCase().includes(st.search.toLowerCase())) : st.threads;
  const sidebar = (
    <ChatThreadSidebar
      threads={filtered} activeId={st.activeId} search={st.search} onSearch={st.setSearch}
      onNew={async () => {
        const r = await createChatThreadAction({ locale: st.locale, studentId: studentId ?? null });
        if (r.thread) { st.setThreads((prev) => [r.thread!, ...prev]); st.setActiveId(r.thread.id); st.setMessages([]); st.setHasMore(false); st.setFoldedTokensSaved(null); st.setMobileListOpen(false); }
      }}
      onSelect={async (id) => {
        st.setActiveId(id); st.setErrorKey(null); st.setMobileListOpen(false); st.setFoldedTokensSaved(null);
        const r = await getThreadMessagesAction({ threadId: id, locale: st.locale });
        if (r.messages) { st.setMessages(r.messages); st.setHasMore(Boolean(r.hasMore)); }
        if (r.thread) st.setThreads((prev) => prev.map((th) => (th.id === id ? r.thread! : th)));
      }}
      onRename={async (id, title) => { await renameChatThreadAction({ threadId: id, title, locale: st.locale }); st.setThreads((prev) => prev.map((th) => (th.id === id ? { ...th, title } : th))); }}
      onDelete={async (id) => { await deleteChatThreadAction({ threadId: id, locale: st.locale }); st.setThreads((prev) => prev.filter((th) => th.id !== id)); if (st.activeId === id) { st.setActiveId(null); st.setMessages([]); st.setHasMore(false); } }}
    />
  );
  if (compact) return st.mobileListOpen ? <div className="max-h-60 overflow-y-auto border-b border-border">{sidebar}</div> : null;
  return (
    <>
      <div className="hidden min-h-0 lg:block">{sidebar}</div>
      {st.mobileListOpen ? <div className="max-h-72 overflow-y-auto border-b border-border lg:hidden">{sidebar}</div> : null}
    </>
  );
}

function getLayoutClasses(compact?: boolean) {
  return compact
    ? { root: "flex h-full flex-col bg-background", main: "flex min-h-0 flex-1 flex-col" }
    : { root: "gts-chat-shell grid grid-cols-1 overflow-hidden rounded-card border border-border bg-background lg:grid-cols-4", main: "flex min-h-0 flex-1 flex-col lg:col-span-3" };
}

function resolvePanelDerived(p: AssistantPanelProps, st: ReturnType<typeof useAssistantChatState>) {
  const activeThread = st.threads.find((th) => th.id === st.activeId) ?? null;
  const lastPrompt = [...st.messages].reverse().find((m) => m.role === "user")?.content ?? null;
  const retryLast = lastPrompt && !st.streaming ? () => st.sendText(lastPrompt, { retry: true }) : undefined;
  const disabled = Boolean(p.chatPausedBudget) || !p.aiConfigured;
  return { activeThread, lastPrompt, retryLast, disabled, cls: getLayoutClasses(p.compactLayout) };
}

export function AssistantChatPanel(p: AssistantPanelProps) {
  const st = useAssistantChatState(p);
  const d = resolvePanelDerived(p, st);
  const clearStudent = async () => {
    if (!d.activeThread) return;
    await updateThreadStudentAction({ threadId: d.activeThread.id, studentId: null, locale: st.locale });
    st.setThreads((prev) => prev.map((th) => (th.id === d.activeThread!.id ? { ...th, studentId: null, studentName: null } : th)));
  };

  return (
    <div className={d.cls.root}>
      <ChatSidebarSlot compact={p.compactLayout} st={st} studentId={p.initialStudentId} />
      <div className={d.cls.main}>
        <ChatTopBar thread={d.activeThread} compactLayout={p.compactLayout} showThreadsToggle onToggleThreads={() => st.setMobileListOpen((v) => !v)} onClearStudent={clearStudent} />
        <PinnedFactsBlock pinned={d.activeThread?.pinned ?? []} onUpdate={st.handleUpdatePins} />
        <ChatStatusBanners isTestAiProxy={p.isTestAiProxy} aiConfigured={p.aiConfigured} chatPausedBudget={p.chatPausedBudget} errorKey={st.errorKey} onRetryError={d.retryLast} />
        <MessageScrollArea messages={st.messages} summary={d.activeThread?.summary} summaryUntilMessageId={d.activeThread?.summaryUntilMessageId} foldedTokensSaved={st.foldedTokensSaved} hasMore={st.hasMore} loadingOlder={st.loadingOlder} activeTool={st.activeTool} forceScrollSeq={st.forceScrollSeq} onLoadOlder={st.handleLoadOlder} onPick={(text) => st.sendText(text)} onPin={st.handlePinFromMessage} />
        <ChatComposerBar input={st.input} streaming={st.streaming} disabled={d.disabled} sttConfigured={Boolean(p.sttConfigured)} lastUserPrompt={d.lastPrompt} usedTokens={d.activeThread?.contextTokens ?? 0} limitTokens={p.memoryLimitTokens} compacting={st.compacting} justFolded={st.justFolded} onChange={st.setInput} onSend={() => st.sendText(st.input)} onStop={st.stopStream} onRetry={() => d.lastPrompt && st.sendText(d.lastPrompt, { retry: true })} onCompact={st.handleCompact} />
      </div>
    </div>
  );
}
