"use client";

import * as React from "react";
import { MessageSquare, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { AssistantChatPanel } from "./assistant-chat-panel";
import type { ChatThreadSummary } from "../chat/types";

interface DrawerBundle { threads: ChatThreadSummary[]; memoryLimitTokens: number; aiConfigured: boolean; isTestAiProxy: boolean; chatPausedBudget: boolean; }

function DrawerBody({ bundle }: { bundle: DrawerBundle | null }) {
  const t = useTranslations("assistant");
  if (!bundle) return <div className="p-6 text-center text-sm text-muted-foreground">{t("loading")}</div>;
  return (
    <AssistantChatPanel
      initialThreads={bundle.threads} initialMessages={[]} initialThreadId={null}
      memoryLimitTokens={bundle.memoryLimitTokens} aiConfigured={bundle.aiConfigured}
      isTestAiProxy={bundle.isTestAiProxy} chatPausedBudget={bundle.chatPausedBudget} compactLayout
    />
  );
}

export function AssistantSideDrawer() {
  const t = useTranslations("assistant");
  const [open, setOpen] = React.useState(false);
  const [bundle, setBundle] = React.useState<DrawerBundle | null>(null);

  async function openDrawer() {
    setOpen(true);
    if (bundle) return;
    const res = await fetch("/api/assistant/threads").catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setBundle({ threads: data.threads ?? [], memoryLimitTokens: data.settings?.memoryLimitTokens ?? 30_000, aiConfigured: Boolean(data.aiConfigured), isTestAiProxy: Boolean(data.isTestAiProxy), chatPausedBudget: Boolean(data.budget?.isChatPaused90) });
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={openDrawer} aria-label={t("drawerOpen")} className="shrink-0">
        <MessageSquare className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">{t("navLabel")}</span>
      </Button>
      {open ? (
        <div className="fixed inset-0 z-modal flex justify-end bg-scrim" role="dialog" aria-modal="true" aria-label={t("pageTitle")}>
          <div className="flex h-full w-full flex-col border-s border-border bg-background shadow-lg sm:max-w-lg">
            <div className="flex h-header items-center justify-between border-b border-border px-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><MessageSquare className="size-4 text-primary" aria-hidden="true" /><span>{t("pageTitle")}</span></span>
              <Button type="button" size="icon" variant="ghost" aria-label={t("close")} onClick={() => setOpen(false)}><X className="size-4" aria-hidden="true" /></Button>
            </div>
            <div className="min-h-0 flex-1"><DrawerBody bundle={bundle} /></div>
          </div>
        </div>
      ) : null}
    </>
  );
}
