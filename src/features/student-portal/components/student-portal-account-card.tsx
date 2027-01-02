"use client";

import * as React from "react";
import { Eye, KeyRound, UserCheck, UserPlus, UserX } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createStudentPortalAccountAction, resetStudentPortalPasswordAction, setStudentPortalAccountActiveAction } from "../staff-account-actions";
import type { StudentPortalAccountSummary } from "../staff-account-queries";
import { previewStudentPortalAction } from "../staff-preview-action";

function SimplePortalModal({ title, hint, body, mono, onClose }: { title: string; hint: string; body: string | null; mono?: boolean; onClose: () => void }) {
  const t = useTranslations("portal.staffCard");
  return (
    <Dialog open={Boolean(body)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{hint}</DialogDescription></DialogHeader>
        <p dir={mono ? "ltr" : undefined} className={`whitespace-pre-wrap rounded-control border border-border bg-surface-subtle p-3 text-sm text-foreground ${mono ? "select-all font-mono font-semibold" : ""}`}>{body}</p>
        <DialogFooter><Button type="button" onClick={onClose}>{t("close")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreatePortalAccessForm({ defaultEmail, busy, onCreate }: { defaultEmail: string | null; busy: boolean; onCreate: (email: string) => void }) {
  const t = useTranslations("portal.staffCard");
  const emailId = React.useId();
  const [email, setEmail] = React.useState(defaultEmail ?? "");
  return (
    <div className="space-y-2.5">
      <FormField id={emailId} label={t("emailLabel")}>
        <Input id={emailId} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} />
      </FormField>
      <Button type="button" size="sm" disabled={busy || !email.includes("@")} onClick={() => onCreate(email)}>
        <UserPlus className="size-3.5" aria-hidden="true" /><span>{t("create")}</span>
      </Button>
    </div>
  );
}

function ExistingPortalAccount({ summary, canEdit, busy, onReset, onToggle }: { summary: StudentPortalAccountSummary; canEdit: boolean; busy: boolean; onReset: () => void; onToggle: () => void }) {
  const t = useTranslations("portal.staffCard");
  const format = useFormatter();
  const lastSignIn = summary.lastSignInAt
    ? format.dateTime(new Date(summary.lastSignInAt), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" })
    : t("never");
  return (
    <div className="space-y-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={summary.isActive ? "success" : "danger"}>{t(summary.isActive ? "active" : "inactive")}</Badge>
        {summary.email ? <span dir="ltr" className="text-xs text-muted-foreground">{summary.email}</span> : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("lastSignIn", { date: lastSignIn })}</p>
      {canEdit ? (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReset}><KeyRound className="size-3.5" aria-hidden="true" /><span>{t("resetPassword")}</span></Button>
          <Button type="button" size="sm" variant={summary.isActive ? "destructive" : "default"} disabled={busy} onClick={onToggle}>
            {summary.isActive ? <UserX className="size-3.5" aria-hidden="true" /> : <UserCheck className="size-3.5" aria-hidden="true" />}
            <span>{t(summary.isActive ? "disable" : "enable")}</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function usePortalCardActions(studentId: string) {
  const t = useTranslations("portal.staffCard");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [tempPwd, setTempPwd] = React.useState<string | null>(null);
  const [previewText, setPreviewText] = React.useState<string | null>(null);

  const run = async <T extends { ok?: boolean }>(fn: () => Promise<T>, onOk: (res: T) => void) => {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) return toast({ title: t("error"), tone: "danger" });
    onOk(res);
  };

  return {
    busy, tempPwd, setTempPwd, previewText, setPreviewText,
    create: (email: string) => void run(() => createStudentPortalAccountAction({ studentId, email, locale }), (r) => { setTempPwd(r.temporaryPassword ?? null); router.refresh(); }),
    toggle: (active: boolean) => void run(() => setStudentPortalAccountActiveAction({ studentId, active, locale }), () => { toast({ title: t(active ? "enabled" : "disabled"), tone: "success" }); router.refresh(); }),
    reset: () => void run(() => resetStudentPortalPasswordAction({ studentId, locale }), (r) => { setTempPwd(r.temporaryPassword ?? null); router.refresh(); }),
    preview: () => void run(() => previewStudentPortalAction({ studentId, locale }), (r) => {
      if (r.home) {
        const centres = r.applications.filter((a) => a.institutionKind === "training_center").length;
        const univs = r.applications.length - centres;
        setPreviewText(`${r.home.firstName} — ${r.home.countryNameFr} / ${r.home.levelNameFr} (${t(`studyPathValues.${r.home.studyPath}`)})\n${t("previewCounts", { docs: r.documents?.documents.length ?? 0, apps: r.applications.length, visas: r.visaFiles.length })}\n${t("previewBreakdown", { univs, centres })}`);
      }
    }),
  };
}

export function StudentPortalAccountCard({ studentId, defaultEmail, canEdit, summary }: { studentId: string; defaultEmail: string | null; canEdit: boolean; summary: StudentPortalAccountSummary }) {
  const t = useTranslations("portal.staffCard");
  const ctrl = usePortalCardActions(studentId);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{t("title")}</CardTitle>
        <Button type="button" variant="ghost" size="sm" disabled={ctrl.busy} onClick={ctrl.preview}><Eye className="size-3.5" aria-hidden="true" /><span>{t("previewButton")}</span></Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {!summary.exists
          ? canEdit ? <CreatePortalAccessForm defaultEmail={defaultEmail} busy={ctrl.busy} onCreate={ctrl.create} /> : <p className="text-sm text-muted-foreground">{t("none")}</p>
          : <ExistingPortalAccount summary={summary} canEdit={canEdit} busy={ctrl.busy} onReset={ctrl.reset} onToggle={() => ctrl.toggle(!summary.isActive)} />}
      </CardContent>
      <SimplePortalModal title={t("tempPasswordTitle")} hint={t("tempPasswordHint")} body={ctrl.tempPwd} mono onClose={() => ctrl.setTempPwd(null)} />
      <SimplePortalModal title={t("previewTitle")} hint={t("previewHint")} body={ctrl.previewText} onClose={() => ctrl.setPreviewText(null)} />
    </Card>
  );
}
