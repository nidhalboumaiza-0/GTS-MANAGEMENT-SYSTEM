"use client";

import * as React from "react";
import { Check, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { confirmApplicationDecisionAction } from "../actions";
import type { ApplicationListItem } from "../types";

export function ConfirmAiDecisionButton({
  app,
  canEdit,
}: {
  app: ApplicationListItem;
  canEdit: boolean;
}) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  if (!app.statusSetByAi || app.statusConfirmedAt) return null;

  async function handleConfirm() {
    setBusy(true);
    const res = await confirmApplicationDecisionAction({ applicationId: app.id, locale });
    setBusy(false);
    if (!res.ok) {
      toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
      return;
    }
    toast({ title: t("toasts.decisionConfirmed"), tone: "success" });
    router.refresh();
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-warning-border bg-warning-bg px-4 py-2 text-xs text-warning-fg sm:px-6"
      data-testid={`ai-decision-banner-${app.id}`}
    >
      <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="font-medium">{t("aiDecision.banner")}</span>
      {canEdit ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          data-testid={`confirm-ai-decision-${app.id}`}
          className="ms-auto border-warning-border bg-surface text-foreground hover:bg-surface-subtle sm:min-h-control-sm"
          onClick={() => void handleConfirm()}
        >
          <Check className="size-3.5" aria-hidden="true" />
          <span>{busy ? t("aiDecision.confirming") : t("actions.confirmDecision")}</span>
        </Button>
      ) : null}
    </div>
  );
}
