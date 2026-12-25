"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { MessageSquare, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getThreadMessagesAction } from "../chat/chat-actions";
import type { ChatMessageItem, ChatThreadSummary } from "../chat/types";
import { AssistantChatPanel } from "./assistant-chat-panel";

interface DrawerBundle {
  threads: ChatThreadSummary[];
  initialMessages: ChatMessageItem[];
  initialHasMore: boolean;
  initialThreadId: string | null;
  memoryLimitTokens: number;
  aiConfigured: boolean;
  sttConfigured: boolean;
  isTestAiProxy: boolean;
  chatPausedBudget: boolean;
}

const STUDENT_PATH_RE = /\/students\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

function extractStudentIdFromPath(pathname: string): string | null {
  const m = STUDENT_PATH_RE.exec(pathname);
  return m ? m[1] : null;
}

function DrawerBody({
  bundle,
  loading,
  loadSeq,
  studentId,
  onActiveThreadChange,
}: {
  bundle: DrawerBundle | null;
  loading: boolean;
  loadSeq: number;
  studentId: string | null;
  onActiveThreadChange: (id: string | null) => void;
}) {
  const t = useTranslations("assistant");
  if (loading || !bundle) return <div className="p-6 text-center text-sm text-muted-foreground">{t("loading")}</div>;
  return (
    <AssistantChatPanel
      key={`${bundle.initialThreadId ?? "new"}:${loadSeq}`}
      initialThreads={bundle.threads}
      initialMessages={bundle.initialMessages}
      initialHasMore={bundle.initialHasMore}
      initialThreadId={bundle.initialThreadId}
      initialStudentId={studentId}
      memoryLimitTokens={bundle.memoryLimitTokens}
      aiConfigured={bundle.aiConfigured}
      sttConfigured={bundle.sttConfigured}
      isTestAiProxy={bundle.isTestAiProxy}
      chatPausedBudget={bundle.chatPausedBudget}
      compactLayout
      onActiveThreadChange={onActiveThreadChange}
    />
  );
}

function pickDrawerThreadId(threads: ChatThreadSummary[], lastId: string | null, studentId: string | null): string | null {
  if (lastId && threads.some((th) => th.id === lastId)) return lastId;
  return studentId ? (threads.find((th) => th.studentId === studentId)?.id ?? null) : null;
}

async function fetchDrawerBundle(locale: AppLocale, lastThreadId: string | null, studentId: string | null): Promise<DrawerBundle | null> {
  const res = await fetch("/api/assistant/threads").catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json()) as {
    threads?: ChatThreadSummary[]; settings?: { memoryLimitTokens?: number };
    aiConfigured?: boolean; sttConfigured?: boolean; isTestAiProxy?: boolean; budget?: { isChatPaused90?: boolean };
  };
  const threads = data.threads ?? [];
  const chosenId = pickDrawerThreadId(threads, lastThreadId, studentId);
  const page = chosenId ? await getThreadMessagesAction({ threadId: chosenId, locale }) : null;
  return {
    threads, initialMessages: page?.messages ?? [], initialHasMore: Boolean(page?.hasMore), initialThreadId: chosenId,
    memoryLimitTokens: data.settings?.memoryLimitTokens ?? 30_000, aiConfigured: Boolean(data.aiConfigured),
    sttConfigured: Boolean(data.sttConfigured),
    isTestAiProxy: Boolean(data.isTestAiProxy), chatPausedBudget: Boolean(data.budget?.isChatPaused90),
  };
}

export function AssistantSideDrawer() {
  const t = useTranslations("assistant");
  const locale = useLocale() as AppLocale;
  const studentId = extractStudentIdFromPath(usePathname());
  const [open, setOpen] = React.useState(false);
  const [bundle, setBundle] = React.useState<DrawerBundle | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadSeq, setLoadSeq] = React.useState(0);
  const lastThreadIdRef = React.useRef<string | null>(null);

  const handleOpenChange = async (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setLoading(true);
    const fresh = await fetchDrawerBundle(locale, lastThreadIdRef.current, studentId);
    if (fresh) {
      setBundle(fresh);
      setLoadSeq((n) => n + 1);
    }
    setLoading(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Trigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={t("drawerOpen")} className="shrink-0">
          <MessageSquare className="size-4" aria-hidden="true" /><span className="hidden sm:inline">{t("navLabel")}</span>
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-overlay bg-scrim" />
        <DialogPrimitive.Content aria-label={t("pageTitle")} className="fixed inset-y-0 end-0 z-modal flex h-full w-full flex-col border-s border-border bg-background text-start text-foreground shadow-lg outline-none sm:max-w-lg">
          <div className="flex h-header shrink-0 items-center justify-between border-b border-border px-4">
            <DialogPrimitive.Title className="flex items-center gap-2 text-sm font-semibold text-foreground"><MessageSquare className="size-4 text-primary" aria-hidden="true" /><span>{t("pageTitle")}</span></DialogPrimitive.Title>
            <DialogPrimitive.Close asChild><Button type="button" size="icon" variant="ghost" aria-label={t("close")}><X className="size-4" aria-hidden="true" /></Button></DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1"><DrawerBody bundle={bundle} loading={loading} loadSeq={loadSeq} studentId={studentId} onActiveThreadChange={(id) => { lastThreadIdRef.current = id; }} /></div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
