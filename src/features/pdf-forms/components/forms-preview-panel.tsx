"use client";

import * as React from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import type { PdfFillMissingItem, PdfFillWarning } from "../types";
import { GivenAnswersSection, type AnswerMeta } from "./given-answers-section";

export interface FormsPreviewState {
  pdfBase64: string;
  filledCount: number;
  totalQuestions: number;
  answeredCount: number;
  missingFields: PdfFillMissingItem[];
  studentToComplete: string[];
  warnings: PdfFillWarning[];
}

/** A2: Avoid doubled numbers such as "Q4 · 4. Date de naissance". */
export function formatMissingQuestionTitle(m: { questionNumber: string | null; label: string }): string {
  const lbl = m.label.trim();
  const qNum = m.questionNumber?.trim();
  if (!qNum) return lbl;
  const digits = /^Q(\d+)/i.exec(qNum)?.[1];
  if (digits && new RegExp(`^(?:Q\\s*)?${digits}(?:[a-z])?\\s*[.):\\-\\s]`, "i").test(lbl)) return lbl;
  return `${qNum} · ${lbl}`;
}

function base64ToPdfBlobUrl(base64: string): string {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
}

function usePdfBlobUrl(pdfBase64: string): string {
  const url = React.useMemo(() => base64ToPdfBlobUrl(pdfBase64), [pdfBase64]);
  React.useEffect(() => () => { URL.revokeObjectURL(url); }, [url]);
  return url;
}

function groupByPage(items: PdfFillMissingItem[]): Array<[number, PdfFillMissingItem[]]> {
  const map = new Map<number, PdfFillMissingItem[]>();
  for (const m of items) {
    const list = map.get(m.page) ?? [];
    list.push(m);
    map.set(m.page, list);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a - b);
}

function WarningsList({ warnings }: { warnings: PdfFillWarning[] }) {
  const t = useTranslations("pdfForms.workspace");
  if (warnings.length === 0) return null;
  return (
    <div role="alert" className="space-y-1.5 rounded-control border border-danger-border bg-danger-bg p-3 text-xs text-danger-fg">
      <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-4 shrink-0" aria-hidden="true" /><span>{t("warningsTitle")}</span></p>
      <ul className="list-disc space-y-0.5 ps-5">
        {warnings.map((w, i) => <li key={`${w.fieldName}-${i}`}><span className="font-medium">{w.label || w.fieldName}</span> — {t(`warningReasons.${w.reason}`)}</li>)}
      </ul>
    </div>
  );
}

function MissingQuestionCard({
  item: m, canEdit, value, checked, onOverride, onToggleSaveKey,
}: {
  item: PdfFillMissingItem; canEdit: boolean; value: string; checked: boolean;
  onOverride: (k: string, v: string, meta?: AnswerMeta) => void; onToggleSaveKey: (k: string, v: boolean) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  const title = formatMissingQuestionTitle(m);
  const meta: AnswerMeta = { label: title, inputType: m.inputType, options: m.options, questionNumber: m.questionNumber, page: m.page };
  return (
    <div className="space-y-1.5 rounded-control border border-warning-border bg-surface p-2">
      <FormField id={`ov-${m.boxId}`} label={title}>
        {m.options && m.options.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {m.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onOverride(m.dataKey, opt, meta)}
                className={value === opt ? "rounded-control border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground" : "rounded-control border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-subtle"}
              >
                {opt}
              </button>
            ))}
          </div>
        ) : (
          <Input id={`ov-${m.boxId}`} type="text" dir={m.inputType === "date" ? "ltr" : undefined} value={value} onChange={(e) => onOverride(m.dataKey, e.target.value, meta)} placeholder={t(m.inputType === "date" ? "dateInputPlaceholder" : "answerInputPlaceholder")} />
        )}
      </FormField>
      {m.reason === "arabic_latin_required" ? <p className="text-xs font-medium text-danger-fg">{t("writeInFrenchLetters")}</p> : null}
      {m.reason === "ambiguous_choice" ? <p className="text-xs font-medium text-warning-fg">{t("ambiguousChoiceHint")}</p> : null}
      {canEdit && m.hasDbField && m.saveableKey ? (
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={checked} onChange={(e) => onToggleSaveKey(m.saveableKey!, e.target.checked)} /><span>{t("saveFieldToStudent")}</span></label>
      ) : <p className="text-xs text-muted-foreground">{t("thisFormOnlyHint")}</p>}
    </div>
  );
}

function MissingQuestionsSection(p: {
  missingFields: PdfFillMissingItem[]; canEdit: boolean; overrides: Record<string, string>;
  saveKeys: Record<string, boolean>; onOverride: (k: string, v: string, meta?: AnswerMeta) => void; onToggleSaveKey: (k: string, v: boolean) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  const pages = groupByPage(p.missingFields);
  if (pages.length === 0) return null;
  const hasAnySaveable = p.missingFields.some((m) => m.hasDbField);
  return (
    <div className="space-y-3 rounded-control border border-warning-border bg-warning-bg p-3">
      <p className="text-sm font-semibold text-warning-fg">{t("missingTitle")}</p>
      {pages.map(([pageIdx, items]) => (
        <div key={pageIdx} className="space-y-2">
          <p className="text-xs font-semibold text-warning-fg">{t("pageHeading", { page: pageIdx + 1 })}</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {items.map((m) => (
              <MissingQuestionCard key={`${m.boxId}-${m.dataKey}`} item={m} canEdit={p.canEdit} value={p.overrides[m.dataKey] ?? ""} checked={Boolean(m.saveableKey && p.saveKeys[m.saveableKey])} onOverride={p.onOverride} onToggleSaveKey={p.onToggleSaveKey} />
            ))}
          </div>
        </div>
      ))}
      {p.canEdit && !hasAnySaveable ? <p className="text-xs text-warning-fg">{t("thisFormOnlyNote")}</p> : null}
    </div>
  );
}

export function FormsPreviewPanel(p: {
  preview: FormsPreviewState; canEdit: boolean; overrides: Record<string, string>;
  metaMap: Record<string, AnswerMeta>; saveKeys: Record<string, boolean>;
  onOverride: (k: string, v: string, meta?: AnswerMeta) => void; onRemoveOverride: (k: string) => void; onToggleSaveKey: (k: string, v: boolean) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  const blobUrl = usePdfBlobUrl(p.preview.pdfBase64);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="info">{t("answeredCounterBadge", { answered: p.preview.answeredCount, total: p.preview.totalQuestions })}</Badge>
        <Badge tone="success">{t("filledCountBadge", { count: p.preview.filledCount })}</Badge>
        {p.preview.missingFields.length > 0 ? <Badge tone="warning">{t("missingCountBadge", { count: p.preview.missingFields.length })}</Badge> : null}
        {p.preview.warnings.length > 0 ? <Badge tone="danger">{t("warningsCountBadge", { count: p.preview.warnings.length })}</Badge> : null}
        {p.preview.studentToComplete.length > 0 ? <Badge tone="info">{t("studentCompleteBadge", { count: p.preview.studentToComplete.length })}</Badge> : null}
      </div>
      <WarningsList warnings={p.preview.warnings} />
      <MissingQuestionsSection missingFields={p.preview.missingFields} canEdit={p.canEdit} overrides={p.overrides} saveKeys={p.saveKeys} onOverride={p.onOverride} onToggleSaveKey={p.onToggleSaveKey} />
      <GivenAnswersSection overrides={p.overrides} metaMap={p.metaMap} onOverride={p.onOverride} onRemove={p.onRemoveOverride} />
      {p.preview.studentToComplete.length > 0 ? (
        <div className="rounded-control border border-info-border bg-info-bg p-3 text-xs text-info-fg">
          <p className="font-semibold">{t("studentToCompleteTitle")}</p>
          <p>{p.preview.studentToComplete.join(" · ")}</p>
        </div>
      ) : null}
      <div className="space-y-2">
        {blobUrl ? (
          <div className="flex justify-end">
            <Button asChild size="sm" variant="outline">
              <a href={blobUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /><span>{t("openPreviewNewTab")}</span></a>
            </Button>
          </div>
        ) : null}
        {blobUrl ? <iframe title={t("previewFrameTitle")} src={blobUrl} className="h-160 min-h-96 w-full rounded-control border border-border bg-surface-subtle" /> : <div className="flex h-96 items-center justify-center rounded-control border border-border bg-surface-subtle text-sm text-muted-foreground">{t("loadingPreview")}</div>}
      </div>
    </div>
  );
}
