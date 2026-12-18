"use client";

import * as React from "react";
import { Flag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { reportVisaScholarshipOutdatedAction } from "../actions";

function ReportDialogForm({
  message,
  submitting,
  onChangeMessage,
  onCancel,
  onSubmit,
}: {
  message: string;
  submitting: boolean;
  onChangeMessage: (val: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="vs-report-message" className="text-sm font-medium text-foreground">
          {t("reportDialog.messageLabel")}
        </label>
        <textarea
          id="vs-report-message"
          value={message}
          onChange={(e) => onChangeMessage(e.target.value)}
          placeholder={t("reportDialog.placeholder")}
          rows={4}
          maxLength={1000}
          required
          className="w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={submitting || message.trim().length < 3}>
          <Flag className="size-4" aria-hidden="true" />
          <span>{t("actions.submitReport")}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function OutdatedInfoReportDialog({
  target,
  onOpenChange,
}: {
  target: { kind: "visa" | "scholarship"; id: string; label: string } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("visaScholarships");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || message.trim().length < 3) return;
    setSubmitting(true);
    const res = await reportVisaScholarshipOutdatedAction({ targetKind: target.kind, targetId: target.id, message: message.trim(), locale });
    setSubmitting(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    setMessage("");
    onOpenChange(false);
    toast({ title: t("toasts.reportSentTitle"), tone: "success" });
  }

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("reportDialog.title")}</DialogTitle>
          <DialogDescription>{target?.label ?? ""}</DialogDescription>
        </DialogHeader>
        <ReportDialogForm
          message={message}
          submitting={submitting}
          onChangeMessage={setMessage}
          onCancel={() => onOpenChange(false)}
          onSubmit={(e) => void handleSubmit(e)}
        />
      </DialogContent>
    </Dialog>
  );
}
