"use client";

import * as React from "react";
import { AlertTriangle, PauseCircle, PlayCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { AiMonthlyBudgetStatus } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { raiseAiBudgetAndResumeAction } from "../actions";

function ResumeBudgetForm({
  suggested,
  onCancel,
  onSuccess,
}: {
  suggested: number;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const t = useTranslations("aiUsage");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [value, setValue] = React.useState(String(suggested));
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorKey(null);
    const res = await raiseAiBudgetAndResumeAction({ newBudgetUsd: Number(value), locale });
    setSaving(false);
    if (res.errorKey) { setErrorKey(res.errorKey); return; }
    toast({ title: t("resume.savedToast"), tone: "success" });
    onSuccess();
    router.refresh();
  }

  return (
    <form onSubmit={handleConfirm} className="space-y-4">
      <FormField id="resume-budget-input" label={t("resume.newBudgetLabel")} hint={t("resume.newBudgetHint")} required>
        <Input id="resume-budget-input" type="number" dir="ltr" step="0.5" min={0.5} max={10000} placeholder="50" value={value} onChange={(e) => setValue(e.target.value)} required />
      </FormField>
      {errorKey ? <p role="alert" className="text-sm font-medium text-danger-fg">{t(`resume.errors.${errorKey}`)}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={saving}>{saving ? tCommon("saving") : t("resume.confirm")}</Button>
      </DialogFooter>
    </form>
  );
}

export function ResumeBudgetDialog({
  open,
  onOpenChange,
  spentUsd,
  budgetUsd,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  spentUsd: number;
  budgetUsd: number;
}) {
  const t = useTranslations("aiUsage");
  const suggested = Math.max(Math.ceil(spentUsd + 10), Math.ceil(budgetUsd + 10), 1);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("resume.title")}</DialogTitle>
          <DialogDescription>{t("resume.description")}</DialogDescription>
        </DialogHeader>
        {open ? <ResumeBudgetForm suggested={suggested} onCancel={() => onOpenChange(false)} onSuccess={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function BannerAdminActions({ isPaused, onOpenResume }: { isPaused: boolean; onOpenResume: () => void }) {
  const t = useTranslations("aiUsage");
  return (
    <div className="flex shrink-0 items-center gap-2">
      {isPaused ? (
        <Button type="button" size="sm" variant="outline" onClick={onOpenResume}>
          <PlayCircle className="size-3.5" aria-hidden="true" />
          <span>{t("resume.button")}</span>
        </Button>
      ) : null}
      <Button asChild size="sm" variant="ghost">
        <Link href="/config/ai-usage">{t("banner.viewUsage")}</Link>
      </Button>
    </div>
  );
}

export function AiBudgetBanner({ status, isAdmin }: { status: AiMonthlyBudgetStatus | null; isAdmin: boolean }) {
  const t = useTranslations("aiUsage");
  const format = useFormatter();
  const [resumeOpen, setResumeOpen] = React.useState(false);

  if (!status || (!status.isPaused100 && !status.isWarning80)) return null;
  if (!isAdmin && !status.isPaused100) return null;

  const isPaused = status.isPaused100;
  const Icon = isPaused ? PauseCircle : AlertTriangle;
  const fmtUsd = (n: number) => format.number(n, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const message = isPaused
    ? t("banner.paused")
    : t("banner.warning80", { percent: format.number(Math.round(status.percentUsed)), spent: fmtUsd(status.spentUsd), budget: fmtUsd(status.budgetUsd) });

  return (
    <>
      <div
        role={isPaused ? "alert" : "status"}
        className={cn(
          "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-sm",
          isPaused ? "border-danger-border bg-danger-bg text-danger-fg" : "border-warning-border bg-warning-bg text-warning-fg",
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="font-medium">{message}</span>
        </div>
        {isAdmin ? <BannerAdminActions isPaused={isPaused} onOpenResume={() => setResumeOpen(true)} /> : null}
      </div>
      {isAdmin ? <ResumeBudgetDialog open={resumeOpen} onOpenChange={setResumeOpen} spentUsd={status.spentUsd} budgetUsd={status.budgetUsd} /> : null}
    </>
  );
}
