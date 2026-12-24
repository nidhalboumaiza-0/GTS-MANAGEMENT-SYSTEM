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
import type { IdentityDiffItem, PassportReadResult } from "../identity-reader";

type ChoiceSource = "saved" | "ai" | "mrz";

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

function DiffChoiceRow(p: { diff: IdentityDiffItem; choice: ChoiceSource; onPick: (src: ChoiceSource) => void }) {
  const t = useTranslations("pdfForms.passportRead");
  const tId = useTranslations("pdfForms.identity");
  const hasDiff = p.diff.changed || p.diff.mrzDisagrees;
  return (
    <div className={`space-y-1.5 rounded-control border p-2.5 text-sm ${p.diff.mrzDisagrees ? "border-danger-border bg-danger-bg" : hasDiff ? "border-warning-border bg-warning-bg" : "border-border bg-surface-subtle"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{tId.has(p.diff.field) ? tId(p.diff.field) : p.diff.field}</span>
        <div className="flex flex-wrap gap-1">{p.diff.mrzDisagrees ? <Badge tone="danger">{t("mrzDisagreeBadge")}</Badge> : null}<Badge tone={hasDiff ? "warning" : "neutral"}>{t(hasDiff ? "diffBadge" : "sameBadge")}</Badge></div>
      </div>
      <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
        <label className="flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface px-2 py-1.5"><input type="radio" name={`pick-${p.diff.field}`} checked={p.choice === "saved"} onChange={() => p.onPick("saved")} /><span className="text-muted-foreground">{t("savedValue")}:</span><span dir="auto" className="truncate font-medium text-foreground">{p.diff.currentValue || "—"}</span></label>
        {p.diff.proposedValue ? <label className="flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface px-2 py-1.5"><input type="radio" name={`pick-${p.diff.field}`} checked={p.choice === "ai"} onChange={() => p.onPick("ai")} /><span className="text-muted-foreground">{t("readValue")}:</span><span dir="auto" className="truncate font-medium text-foreground">{p.diff.proposedValue}</span></label> : null}
        {p.diff.mrzDisagrees && p.diff.mrzValue ? <label className="flex cursor-pointer items-center gap-1.5 rounded-control border border-danger-border bg-surface px-2 py-1.5 sm:col-span-2"><input type="radio" name={`pick-${p.diff.field}`} checked={p.choice === "mrz"} onChange={() => p.onPick("mrz")} /><span className="text-muted-foreground">{t("mrzValue")}:</span><span dir="ltr" className="truncate font-medium text-foreground">{p.diff.mrzValue}</span></label> : null}
      </div>
    </div>
  );
}

function ExtractedResultsPane(p: { readResult: PassportReadResult | null; choices: Record<string, ChoiceSource>; saving: boolean; canSave: boolean; onPick: (f: string, s: ChoiceSource) => void; onConfirm: () => void }) {
  const t = useTranslations("pdfForms.passportRead");
  if (!p.readResult) return <div />;
  const showMrzWarn = p.readResult.mrz.detected && (!p.readResult.mrz.valid || p.readResult.mrzMismatches.length > 0);
  return (
    <div className="space-y-3">
      {showMrzWarn ? (
        <div role="alert" className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div><p className="font-semibold">{t("mrzWarningTitle")}</p><ul className="mt-1 list-disc ps-4">{p.readResult.mrz.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>
        </div>
      ) : null}
      <div className="space-y-2">{p.readResult.diffs.map((d) => <DiffChoiceRow key={d.field} diff={d} choice={p.choices[d.field] ?? "saved"} onPick={(src) => p.onPick(d.field, src)} />)}</div>
      <Button type="button" disabled={p.saving || !p.canSave} onClick={p.onConfirm} className="w-full"><Check className="size-4" aria-hidden="true" /><span>{p.saving ? t("saving") : t("confirmSave")}</span></Button>
    </div>
  );
}

function initChoices(result: PassportReadResult): Record<string, ChoiceSource> {
  const map: Record<string, ChoiceSource> = {};
  for (const d of result.diffs) map[d.field] = d.mrzDisagrees || (d.changed && d.currentValue) ? "saved" : "ai";
  return map;
}

function buildConfirmPayload(studentId: string, result: PassportReadResult, choices: Record<string, ChoiceSource>, locale: AppLocale) {
  const payload: Record<string, string> = { studentId, locale };
  for (const d of result.diffs) {
    const pick = choices[d.field] ?? "saved";
    if (pick === "saved") continue;
    const val = pick === "mrz" ? d.mrzValue : d.proposedValue;
    if (val?.trim()) payload[d.field] = val.trim();
  }
  return payload;
}

export function PassportReadDialog(p: { open: boolean; onOpenChange: (open: boolean) => void; documentFileId: string; studentId?: string }) {
  const t = useTranslations("pdfForms.passportRead");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [state, setState] = React.useState<{ loading: boolean; saving: boolean; errorKey: string | null; previewUrl: string | null; mediaType: string; readResult: PassportReadResult | null; choices: Record<string, ChoiceSource> }>({
    loading: false, saving: false, errorKey: null, previewUrl: null, mediaType: "application/pdf", readResult: null, choices: {},
  });

  async function runRead() {
    setState((s) => ({ ...s, loading: true, errorKey: null }));
    const res = await readPassportDocumentAction({ documentFileId: p.documentFileId, locale });
    if (res.errorKey) return setState((s) => ({ ...s, loading: false, errorKey: res.errorKey ?? "readFailed" }));
    setState((s) => ({ ...s, loading: false, previewUrl: res.previewUrl ?? null, mediaType: res.mimeType ?? "application/pdf", readResult: res.result ?? null, choices: res.result ? initChoices(res.result) : {} }));
  }

  async function confirmSave() {
    if (!state.readResult || !p.studentId) return;
    setState((s) => ({ ...s, saving: true }));
    const res = await confirmPassportIdentityAction(buildConfirmPayload(p.studentId, state.readResult, state.choices, locale));
    setState((s) => ({ ...s, saving: false }));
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
            <ScanPreviewPane previewUrl={state.previewUrl} mediaType={state.mediaType} loading={state.loading} errorKey={state.errorKey} onStart={runRead} />
            <ExtractedResultsPane readResult={state.readResult} choices={state.choices} saving={state.saving} canSave={Boolean(p.studentId)} onPick={(f, src) => setState((s) => ({ ...s, choices: { ...s.choices, [f]: src } }))} onConfirm={confirmSave} />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
