"use client";

import * as React from "react";
import { FileText, IdCard, Pencil, Save, ShieldAlert, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveStudentIdentityAction } from "../actions";
import type { StudentIdentityRecord, StudentMaritalStatus, StudentSex } from "../types";

const IDENTITY_KEYS = [
  "birthDate", "birthPlace", "birthCountry", "nationality", "sex", "maritalStatus",
  "fatherName", "motherName", "nationalIdNumber", "passportIssueDate", "passportIssuingAuthority", "aiConsentOn",
] as const;

function initFormState(id: StudentIdentityRecord | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of IDENTITY_KEYS) out[k] = id?.[k] ?? "";
  return out;
}

function buildSavePayload(studentId: string, form: Record<string, string>, locale: AppLocale) {
  const payload: Record<string, string | null> = {};
  for (const k of IDENTITY_KEYS) payload[k] = form[k] || null;
  return {
    studentId,
    ...payload,
    sex: (form.sex || null) as StudentSex | null,
    maritalStatus: (form.maritalStatus || null) as StudentMaritalStatus | null,
    locale,
  };
}

function IdentityFormFields({ form, set }: { form: Record<string, string>; set: (k: string, v: string) => void }) {
  const t = useTranslations("pdfForms.identity");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <FormField id="id-birth-date" label={t("birthDate")}><Input id="id-birth-date" type="date" dir="ltr" value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} placeholder="2003-04-12" /></FormField>
      <FormField id="id-birth-place" label={t("birthPlace")}><Input id="id-birth-place" value={form.birthPlace} onChange={(e) => set("birthPlace", e.target.value)} placeholder={t("birthPlacePh")} /></FormField>
      <FormField id="id-birth-country" label={t("birthCountry")}><Input id="id-birth-country" value={form.birthCountry} onChange={(e) => set("birthCountry", e.target.value)} placeholder={t("birthCountryPh")} /></FormField>
      <FormField id="id-nationality" label={t("nationality")}><Input id="id-nationality" value={form.nationality} onChange={(e) => set("nationality", e.target.value)} placeholder={t("nationalityPh")} /></FormField>
      <FormField id="id-sex" label={t("sex")}><select id="id-sex" value={form.sex} onChange={(e) => set("sex", e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("unspecified")}</option>{(["M", "F", "X"] as const).map((s) => <option key={s} value={s}>{t(`sexOptions.${s}`)}</option>)}</select></FormField>
      <FormField id="id-marital" label={t("maritalStatus")}><select id="id-marital" value={form.maritalStatus} onChange={(e) => set("maritalStatus", e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("unspecified")}</option>{(["single", "married", "divorced", "widowed", "other"] as const).map((s) => <option key={s} value={s}>{t(`maritalOptions.${s}`)}</option>)}</select></FormField>
      <FormField id="id-father" label={t("fatherName")}><Input id="id-father" value={form.fatherName} onChange={(e) => set("fatherName", e.target.value)} placeholder={t("fatherNamePh")} /></FormField>
      <FormField id="id-mother" label={t("motherName")}><Input id="id-mother" value={form.motherName} onChange={(e) => set("motherName", e.target.value)} placeholder={t("motherNamePh")} /></FormField>
      <FormField id="id-cin" label={t("nationalIdNumber")}><Input id="id-cin" dir="ltr" value={form.nationalIdNumber} onChange={(e) => set("nationalIdNumber", e.target.value)} placeholder="09123456" /></FormField>
      <FormField id="id-pp-issue" label={t("passportIssueDate")}><Input id="id-pp-issue" type="date" dir="ltr" value={form.passportIssueDate} onChange={(e) => set("passportIssueDate", e.target.value)} placeholder="2023-06-01" /></FormField>
      <FormField id="id-pp-auth" label={t("passportIssuingAuthority")}><Input id="id-pp-auth" value={form.passportIssuingAuthority} onChange={(e) => set("passportIssuingAuthority", e.target.value)} placeholder={t("passportAuthorityPh")} /></FormField>
      <FormField id="id-consent" label={t("aiConsentOn")}><Input id="id-consent" type="date" dir="ltr" value={form.aiConsentOn} onChange={(e) => set("aiConsentOn", e.target.value)} placeholder="2026-12-24" /></FormField>
    </div>
  );
}

function IdentitySummaryGrid({ identity }: { identity: StudentIdentityRecord | null }) {
  const t = useTranslations("pdfForms.identity");
  const rows: Array<[string, string | null | undefined]> = [
    [t("birthDate"), identity?.birthDate], [t("birthPlace"), identity?.birthPlace], [t("nationality"), identity?.nationality],
    [t("sex"), identity?.sex ? t(`sexOptions.${identity.sex}`) : null], [t("nationalIdNumber"), identity?.nationalIdNumber], [t("aiConsentOn"), identity?.aiConsentOn],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {rows.map(([label, val]) => (
        <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd dir="auto" className="truncate font-medium text-foreground">{val || "—"}</dd></div>
      ))}
    </dl>
  );
}

export function StudentIdentityCard(p: { studentId: string; identity: StudentIdentityRecord | null; identityAiEnabled: boolean; canEdit: boolean }) {
  const t = useTranslations("pdfForms.identity");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [form, setForm] = React.useState<Record<string, string>>(() => initFormState(p.identity));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveStudentIdentityAction(buildSavePayload(p.studentId, form, locale));
    setBusy(false);
    if (res.errorKey) return toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    toast({ title: t("savedToast"), tone: "success" });
    setEditing(false);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base"><IdCard className="size-4 text-primary" aria-hidden="true" /><span>{t("title")}</span></CardTitle>
          <Badge tone={p.identity?.aiConsentOn ? "success" : "neutral"}>{t(p.identity?.aiConsentOn ? "consentBadge" : "noConsentBadge")}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="default"><Link href={`/students/${p.studentId}/forms`}><FileText className="size-3.5" aria-hidden="true" /><span>{t("fillFormButton")}</span></Link></Button>
          {p.canEdit && !editing ? <Button type="button" size="sm" variant="outline" onClick={() => { setForm(initFormState(p.identity)); setEditing(true); }}><Pencil className="size-3.5" aria-hidden="true" /><span>{t("editButton")}</span></Button> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!p.identityAiEnabled ? <div className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-2.5 text-xs text-warning-fg"><ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{t("aiDisabledNotice")}</span></div> : null}
        {editing ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <IdentityFormFields form={form} set={(k, v) => setForm((prev) => ({ ...prev, [k]: v }))} />
            <div className="flex flex-wrap gap-2"><Button type="submit" size="sm" disabled={busy}><Save className="size-3.5" aria-hidden="true" /><span>{t("saveButton")}</span></Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}><X className="size-3.5" aria-hidden="true" /><span>{t("cancelButton")}</span></Button></div>
          </form>
        ) : <IdentitySummaryGrid identity={p.identity} />}
      </CardContent>
    </Card>
  );
}
