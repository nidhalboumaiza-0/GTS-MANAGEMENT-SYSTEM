import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AssistantChatPanel } from "@/features/assistant";
import { listLatestThreadMessages, listUserChatThreads } from "@/features/assistant/chat/chat-queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { getAiChatSettings, getAiMonthlyBudgetStatus, isAiConfigured, isOfficialAnthropicBaseUrl, isSttConfigured } from "@/lib/ai";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: activeLocale, namespace: "assistant" });
  return { title: t("pageTitle") };
}

export default async function AssistantPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);

  const session = await requireUser({ locale: activeLocale });
  const t = await getTranslations("assistant");
  const [threads, settings, budget] = await Promise.all([
    listUserChatThreads(session.supabase, session.user.id, undefined, 40),
    getAiChatSettings(session.supabase),
    getAiMonthlyBudgetStatus(session.supabase),
  ]);
  const initialThreadId = threads[0]?.id ?? null;
  const latestPage = initialThreadId
    ? await listLatestThreadMessages(session.supabase, initialThreadId, 60)
    : { messages: [], hasMore: false };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold text-foreground">{t("pageTitle")}</h1>
      <AssistantChatPanel
        initialThreads={threads}
        initialMessages={latestPage.messages}
        initialHasMore={latestPage.hasMore}
        initialThreadId={initialThreadId}
        memoryLimitTokens={settings.memoryLimitTokens}
        aiConfigured={isAiConfigured()}
        sttConfigured={isSttConfigured()}
        isTestAiProxy={!isOfficialAnthropicBaseUrl()}
        chatPausedBudget={budget.isChatPaused90}
      />
    </div>
  );
}
