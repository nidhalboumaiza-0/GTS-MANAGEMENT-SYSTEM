"use client";

import * as React from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Mail, Pencil } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { revealStudentCredentialAction } from "../actions";
import type { StudentCredentialSummary } from "../types";
import { EditCredentialsDialog } from "./edit-credentials-dialog";

interface ApplicationEmailCardProps {
  studentId: string;
  studentApplicationEmail: string | null;
  summary: StudentCredentialSummary;
}

const PASSWORD_DOTS = "••••••••••••";

function CopyButton({
  copied,
  ariaLabel,
  disabled,
  onClick,
}: {
  copied: boolean;
  ariaLabel: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const t = useTranslations("credentials");
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
      {copied ? <Check className="size-4 text-success-fg" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      <span>{t("actions.copy")}</span>
    </Button>
  );
}

function CredentialRows(p: {
  email: string;
  revealedPassword: string | null;
  revealing: boolean;
  copiedField: "email" | "password" | null;
  onCopyEmail: () => void;
  onToggleReveal: () => void;
  onCopyPassword: () => void;
}) {
  const t = useTranslations("credentials");
  const isRevealed = p.revealedPassword !== null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="flex items-center justify-between gap-2 rounded-control border border-border bg-muted/20 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">{t("fields.email")}</p>
          <p dir="ltr" className="truncate text-sm font-medium text-foreground">{p.email}</p>
        </div>
        <CopyButton copied={p.copiedField === "email"} ariaLabel={t("actions.copyEmail")} onClick={p.onCopyEmail} />
      </div>
      <div className="flex items-center justify-between gap-2 rounded-control border border-border bg-muted/20 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">{t("fields.password")}</p>
          <p dir="ltr" data-testid="application-email-password-value" className="truncate font-mono text-sm font-medium text-foreground">
            {isRevealed ? p.revealedPassword : PASSWORD_DOTS}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" variant="ghost" size="sm" aria-label={t(isRevealed ? "actions.hidePassword" : "actions.showPassword")} aria-pressed={isRevealed} disabled={p.revealing} onClick={p.onToggleReveal}>
            {isRevealed ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </Button>
          <CopyButton copied={p.copiedField === "password"} ariaLabel={t("actions.copyPassword")} disabled={p.revealing} onClick={p.onCopyPassword} />
        </div>
      </div>
    </div>
  );
}

function EmptyCredentialRow({ displayEmail, copiedEmail, onCopyEmail }: { displayEmail: string | null; copiedEmail: boolean; onCopyEmail: () => void }) {
  const t = useTranslations("credentials");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-dashed border-border bg-muted/10 p-3">
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <Mail className="size-4 shrink-0" aria-hidden="true" />
        <span>{displayEmail ? t("card.emptyWithEmail", { email: displayEmail }) : t("card.empty")}</span>
      </div>
      {displayEmail ? <CopyButton copied={copiedEmail} ariaLabel={t("actions.copyEmail")} onClick={onCopyEmail} /> : null}
    </div>
  );
}

function CredentialUpdatedFooter({ updatedAt, updatedByName }: { updatedAt: string; updatedByName: string | null }) {
  const t = useTranslations("credentials");
  const format = useFormatter();
  const formattedDate = format.dateTime(new Date(updatedAt), { dateStyle: "medium", timeStyle: "short" });
  return (
    <p className="text-xs text-muted-foreground">
      {updatedByName ? t("card.updatedByAt", { name: updatedByName, date: formattedDate }) : t("card.updatedAt", { date: formattedDate })}
    </p>
  );
}

function useCredentialCardActions(studentId: string) {
  const t = useTranslations("credentials");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [revealedPassword, setRevealedPassword] = React.useState<string | null>(null);
  const [revealing, setRevealing] = React.useState(false);
  const [copiedField, setCopiedField] = React.useState<"email" | "password" | null>(null);

  async function copyText(text: string, field: "email" | "password") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      toast({ title: t(field === "email" ? "toasts.emailCopied" : "toasts.passwordCopied"), tone: "success" });
      setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 2000);
    } catch {
      toast({ title: t("errors.copyFailed"), tone: "danger" });
    }
  }

  async function fetchPassword(): Promise<string | null> {
    setRevealing(true);
    const res = await revealStudentCredentialAction({ studentId, locale });
    setRevealing(false);
    if (!res.ok || !res.data) {
      toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
      return null;
    }
    router.refresh();
    return res.data.password;
  }

  return { revealedPassword, setRevealedPassword, revealing, copiedField, copyText, fetchPassword };
}

export function ApplicationEmailCard({ studentId, studentApplicationEmail, summary }: ApplicationEmailCardProps) {
  const t = useTranslations("credentials");
  const [editOpen, setEditOpen] = React.useState(false);
  const state = useCredentialCardActions(studentId);
  const displayEmail = summary.email ?? studentApplicationEmail;

  const onToggleReveal = async () => {
    if (state.revealedPassword !== null) return state.setRevealedPassword(null);
    const pw = await state.fetchPassword();
    if (pw !== null) state.setRevealedPassword(pw);
  };
  const onCopyPassword = async () => {
    const pw = state.revealedPassword ?? (await state.fetchPassword());
    if (pw !== null) await state.copyText(pw, "password");
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><KeyRound className="size-4 text-primary" aria-hidden="true" /><CardTitle>{t("card.title")}</CardTitle></div>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="size-3.5" aria-hidden="true" /><span>{t(summary.hasCredentials ? "actions.change" : "actions.set")}</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {summary.hasCredentials && displayEmail ? (
            <CredentialRows email={displayEmail} revealedPassword={state.revealedPassword} revealing={state.revealing} copiedField={state.copiedField} onCopyEmail={() => state.copyText(displayEmail, "email")} onToggleReveal={onToggleReveal} onCopyPassword={onCopyPassword} />
          ) : (
            <EmptyCredentialRow displayEmail={displayEmail} copiedEmail={state.copiedField === "email"} onCopyEmail={() => { if (displayEmail) void state.copyText(displayEmail, "email"); }} />
          )}
          {summary.hasCredentials && summary.updatedAt ? <CredentialUpdatedFooter updatedAt={summary.updatedAt} updatedByName={summary.updatedByName} /> : null}
        </CardContent>
      </Card>
      <EditCredentialsDialog open={editOpen} onOpenChange={setEditOpen} studentId={studentId} initialEmail={displayEmail ?? ""} hasExisting={summary.hasCredentials} onSaved={() => state.setRevealedPassword(null)} />
    </>
  );
}
