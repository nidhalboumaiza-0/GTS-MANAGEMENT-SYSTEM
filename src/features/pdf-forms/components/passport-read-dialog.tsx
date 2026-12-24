"use client";

import * as React from "react";
import { AlertTriangle, Check, ScanSearch } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { confirmPassportIdentityAction, readPassportDocumentAction } from "../actions";
import type { PassportReadResult } from "../identity-reader";

function ScanPreviewPane(p: { previewUrl: string | null; mediaType: string; loading: boolean; errorKey: string | null; onStart: () => void }) {
  const t = useTranslations("pdfForms.passportRead");
  return (
    <div className="space-y-2">
      {p.previewUrl ? (
        p.mediaType === "application/pdf" ? (
          <iframe src={p.previewUrl} title={t("scanPreview")} className="h-80 w-full rounded-control border border-border bg-surface-subtle" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.previewUrl} alt={t("scanPreview")} className="max-h-80 w-full rounded-control border border-border bg-surface-subtle object-contain" />
        )
      ) : (
        <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-control border border-dashed border-border-strong bg-surface-subtle p-4 text-center text-sm text-muted-foreground">
          <p>{t("consentNote")}</p>
          <Button type="button" size="sm" disabled={p.loading} onClick={p.onStart}><ScanSearch className="size-4" aria-hidden="true" /><span>{p.loading ? t("reading") : t("startRead")}</span></Button>
        </div>
      )}
      {p.errorKey ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-3 text-sm text-danger-fg">{t(`errors.${p.errorKey}`)}</div> : null}
    </div>
  );
}

function ExtractedDiffsPane(p: { readResult: PassportReadResult | null; saving: boolean; onConfirm: () => void }) {
  const t = useTranslations("pdfForms.passportRead");
  if (!p.readResult) return <div />;
  return (
    <div className="space-y-3">
      {p.readResult.mrz.detected && !p.readResult.mrz.valid ? (
        <div role="alert" className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div><p className="font-semibold">{t("mrzWarningTitle")}</p><ul className="mt-1 list-disc ps-4">{p.readResult.mrz.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>
        </div>
      ) : null}
      <div className="space-y-2">
        {p.readResult.diffs.map((d) => (
          <div key={d.field} className={`rounded-control border p-2.5 text-sm ${d.changed ? "border-warning-border bg-warning-bg" : "border-border bg-surface-subtle"}`}>
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{d.field}</span><Badge tone={d.changed ? "warning" : "neutral"}>{t(d.changed ? "diffBadge" : "sameBadge")}</Badge></div>
            <p dir="auto" className="mt-0.5 font-medium text-foreground">{d.proposedValue}</p>
            {d.changed && d.currentValue ? <p dir="auto" className="text-xs text-muted-foreground line-through">{d.currentValue}</p> : null}
          </div>
        ))}
        <Button type="button" disabled={p.saving} onClick={p.onConfirm} className="w-full"><Check className="size-4" aria-hidden="true" /><span>{p.saving ? t("saving") : t("confirmSave")}</span></Button>
      </div>
    </div>
  );
}

function buildConfirmPayload(studentId: string, readResult: PassportReadResult, locale: AppLocale) {
  const ex = readResult.extracted;
  return {
    studentId, firstName: ex.firstName ?? undefined, lastName: ex.lastName ?? undefined,
    passportNumber: ex.passportNumber ?? undefined, passportExpiry: ex.passportExpiryDate ?? undefined,
    birthDate: ex.birthDate, birthPlace: ex.birthPlace, birthCountry: ex.birthCountry, nationality: ex.nationality,
    sex: ex.sex, nationalIdNumber: ex.nationalIdNumber, passportIssueDate: ex.passportIssueDate,
    passportIssuingAuthority: ex.passportIssuingAuthority, fatherName: ex.fatherName, motherName: ex.motherName, locale,
  };
}

export function PassportReadDialog(p: {
  open: boolean; onOpenChange: (open: boolean) => void; studentId: string; storagePath: string;
  mediaType: "application/pdf" | "image/jpeg" | "image/png" | "image/webp"; docCode: "passport" | "id_card" | "cin" | "national_id";
}) {
  const t = useTranslations("pdfForms.passportRead");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [readResult, setReadResult] = React.useState<PassportReadResult | null>(null);

  async function runRead() {
    setLoading(true); setErrorKey(null);
    const res = await readPassportDocumentAction({ studentId: p.studentId, storagePath: p.storagePath, mediaType: p.mediaType, docCode: p.docCode, locale });
    setLoading(false);
    if (res.errorKey) return setErrorKey(res.errorKey);
    setPreviewUrl(res.previewUrl ?? null); setReadResult(res.result ?? null);
  }

  async function confirmSave() {
    if (!readResult) return;
    setSaving(true);
    const res = await confirmPassportIdentityAction(buildConfirmPayload(p.studentId, readResult, locale));
    setSaving(false);
    if (res.errorKey) return toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    toast({ title: t("savedToast"), tone: "success" }); p.onOpenChange(false); router.refresh();
  }

  return (
    <DialogPrimitive.Root open={p.open} onOpenChange={p.onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-overlay bg-scrim" />
        <DialogPrimitive.Content className="fixed inset-4 z-modal mx-auto my-auto flex max-h-screen max-w-4xl flex-col overflow-hidden rounded-modal border border-border bg-surface text-foreground shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <DialogPrimitive.Title className="flex items-center gap-2 text-base font-semibold"><ScanSearch className="size-4 text-primary" aria-hidden="true" /><span>{t("title")}</span></DialogPrimitive.Title>
            <DialogPrimitive.Close asChild><Button type="button" size="sm" variant="ghost">{t("close")}</Button></DialogPrimitive.Close>
          </div>
          <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
            <ScanPreviewPane previewUrl={previewUrl} mediaType={p.mediaType} loading={loading} errorKey={errorKey} onStart={runRead} />
            <ExtractedDiffsPane readResult={readResult} saving={saving} onConfirm={confirmSave} />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
