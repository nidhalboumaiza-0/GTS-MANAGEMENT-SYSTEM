"use client";

import * as React from "react";
import { createChatThreadAction, deleteChatThreadAction, getThreadMessagesAction, renameChatThreadAction, updateThreadStudentAction } from "../chat/chat-actions";
import { ChatComposerBar, ChatStatusBanners, ChatTopBar, MessageScrollArea } from "./assistant-chat-sections";
import { ChatThreadSidebar } from "./chat-thread-sidebar";
import { PinnedFactsBlock } from "./pinned-facts-block";
import { useAssistantChatState, type AssistantPanelProps } from "./use-assistant-chat";

export type { AssistantPanelProps };

function useThreadSidebarActions(st: ReturnType<typeof useAssistantChatState>, studentId?: string | null) {
  const onNew = async () => {
    const r = await createChatThreadAction({ locale: st.locale, studentId: studentId ?? null });
    if (!r.thread) return;
    st.setThreads((prev) => [r.thread!, ...prev]);
    st.setActiveId(r.thread.id);
    st.setMessages([]);
    st.setHasMore(false);
    st.setFoldedTokensSaved(null);
    st.setMobileListOpen(false);
  };
  const onSelect = async (id: string) => {
    st.setActiveId(id); st.setErrorKey(null); st.setMobileListOpen(false); st.setFoldedTokensSaved(null);
    const r = await getThreadMessagesAction({ threadId: id, locale: st.locale });
    if (r.messages) { st.setMessages(r.messages); st.setHasMore(Boolean(r.hasMore)); }
    if (r.thread) st.setThreads((prev) => prev.map((th) => (th.id === id ? r.thread! : th)));
  };
  const onRename = async (id: string, title: string) => {
    await renameChatThreadAction({ threadId: id, title, locale: st.locale });
    st.setThreads((prev) => prev.map((th) => (th.id === id ? { ...th, title } : th)));
  };
  const onDelete = async (id: string) => {
    await deleteChatThreadAction({ threadId: id, locale: st.locale });
    st.setThreads((prev) => prev.filter((th) => th.id !== id));
    if (st.activeId === id) { st.setActiveId(null); st.setMessages([]); st.setHasMore(false); }
  };
  return { onNew, onSelect, onRename, onDelete };
}

function ChatSidebarSlot({ compact, desktopOpen, st, studentId }: { compact?: boolean; desktopOpen: boolean; st: ReturnType<typeof useAssistantChatState>; studentId?: string | null }) {
  const actions = useThreadSidebarActions(st, studentId);
  const filtered = st.search.trim() ? st.threads.filter((th) => th.title.toLowerCase().includes(st.search.toLowerCase())) : st.threads;
  const sidebar = <ChatThreadSidebar threads={filtered} activeId={st.activeId} search={st.search} onSearch={st.setSearch} {...actions} />;
  if (compact) return st.mobileListOpen ? <div className="max-h-60 overflow-y-auto border-b border-border">{sidebar}</div> : null;
  return (
    <>
      {desktopOpen ? <div className="hidden min-h-0 w-sidebar shrink-0 lg:block">{sidebar}</div> : null}
      {st.mobileListOpen ? <div className="max-h-72 overflow-y-auto border-b border-border lg:hidden">{sidebar}</div> : null}
    </>
  );
}

function resolvePanelDerived(p: AssistantPanelProps, st: ReturnType<typeof useAssistantChatState>) {
  const activeThread = st.threads.find((th) => th.id === st.activeId) ?? null;
  const lastPrompt = [...st.messages].reverse().find((m) => m.role === "user")?.content ?? null;
  const retryLast = lastPrompt && !st.streaming ? () => st.sendText(lastPrompt, { retry: true }) : undefined;
  const disabled = Boolean(p.chatPausedBudget) || !p.aiConfigured;
  return { activeThread, lastPrompt, retryLast, disabled };
}

export function AssistantChatPanel(p: AssistantPanelProps) {
  const st = useAssistantChatState(p);
  const d = resolvePanelDerived(p, st);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = React.useState(true);
  const [pinsOpen, setPinsOpen] = React.useState(false);

  const toggleThreads = () => {
    if (!p.compactLayout && typeof window !== "undefined" && window.innerWidth >= 1024) setDesktopSidebarOpen((v) => !v);
    else st.setMobileListOpen((v) => !v);
  };
  const clearStudent = async () => {
    if (!d.activeThread) return;
    await updateThreadStudentAction({ threadId: d.activeThread.id, studentId: null, locale: st.locale });
    st.setThreads((prev) => prev.map((th) => (th.id === d.activeThread!.id ? { ...th, studentId: null, studentName: null } : th)));
  };

  return (
    <div className={p.compactLayout ? "flex h-full flex-col bg-background" : "gts-chat-shell flex bg-background"}>
      <ChatSidebarSlot compact={p.compactLayout} desktopOpen={desktopSidebarOpen} st={st} studentId={p.initialStudentId} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ChatTopBar thread={d.activeThread} compactLayout={p.compactLayout} showThreadsToggle onToggleThreads={toggleThreads} onClearStudent={clearStudent} onTogglePins={() => setPinsOpen((v) => !v)} pinsCount={d.activeThread?.pinned?.length ?? 0} />
        <PinnedFactsBlock pinned={d.activeThread?.pinned ?? []} open={pinsOpen} onClose={() => setPinsOpen(false)} onUpdate={st.handleUpdatePins} />
        <ChatStatusBanners isTestAiProxy={p.isTestAiProxy} aiConfigured={p.aiConfigured} chatPausedBudget={p.chatPausedBudget} errorKey={st.errorKey} onRetryError={d.retryLast} />
        <MessageScrollArea messages={st.messages} summary={d.activeThread?.summary} summaryUntilMessageId={d.activeThread?.summaryUntilMessageId} foldedTokensSaved={st.foldedTokensSaved} hasMore={st.hasMore} loadingOlder={st.loadingOlder} activeTool={st.activeTool} forceScrollSeq={st.forceScrollSeq} onLoadOlder={st.handleLoadOlder} onPick={(text) => st.sendText(text)} onPin={st.handlePinFromMessage} />
        <ChatComposerBar input={st.input} streaming={st.streaming} disabled={d.disabled} sttConfigured={Boolean(p.sttConfigured)} lastUserPrompt={d.lastPrompt} usedTokens={d.activeThread?.contextTokens ?? 0} limitTokens={p.memoryLimitTokens} compacting={st.compacting} justFolded={st.justFolded} onChange={st.setInput} onSend={() => st.sendText(st.input)} onStop={st.stopStream} onRetry={() => d.lastPrompt && st.sendText(d.lastPrompt, { retry: true })} onCompact={st.handleCompact} />
      </div>
    </div>
  );
}
