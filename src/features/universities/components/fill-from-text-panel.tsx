"use client";

import * as React from "react";
import { AlertTriangle, Mail, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { extractUniversityFromTextAction } from "../ai-actions";
import type { UniversityDraftResult } from "../ai/schemas";

export interface DraftTextFieldKeyMap {
  name: string; city: string; websiteUrl: string; applicationUrl: string; howToApply: string; languageRequirement: string;
}

interface DraftDiffRow {
  key: keyof DraftTextFieldKeyMap | "countryId" | "fee";
  labelKey: string; oldVal: string; newVal: string; quote: string | null; quoteVerified: boolean;
}

function currencyDecimals(code: string): number {
  return code.toUpperCase() === "TND" ? 3 : 2;
}

function buildDiffRows(
  draft: UniversityDraftResult,
  current: DraftTextFieldKeyMap & { countryLabel: string; feeLabel: string },
): DraftDiffRow[] {
  const rows: DraftDiffRow[] = [];
  const scalars: Array<[keyof DraftTextFieldKeyMap, string, { value: string | null; quote: string | null; quoteVerified?: boolean }]> = [
    ["name", "form.nameLabel", draft.name], ["city", "form.cityLabel", draft.city],
    ["websiteUrl", "form.websiteLabel", draft.websiteUrl], ["applicationUrl", "form.applicationUrlLabel", draft.applicationUrl],
    ["howToApply", "detail.howToApply", draft.howToApply], ["languageRequirement", "detail.languageRequirement", draft.languageRequirement],
  ];
  for (const [key, labelKey, e] of scalars) {
    if (e.value) rows.push({ key, labelKey, oldVal: current[key] ?? "", newVal: e.value, quote: e.quote, quoteVerified: e.quoteVerified !== false });
  }
  if (draft.countryName.value) {
    rows.push({ key: "countryId", labelKey: "form.countryLabel", oldVal: current.countryLabel, newVal: draft.countryName.value, quote: draft.countryName.quote, quoteVerified: draft.countryName.quoteVerified !== false });
  }
  if (draft.feeAmount.value !== null) {
    const cur = (draft.feeCurrency.value ?? "EUR").toUpperCase();
    rows.push({ key: "fee", labelKey: "aiCatalog.feeLabel", oldVal: current.feeLabel, newVal: `${draft.feeAmount.value} ${cur}`, quote: draft.feeAmount.quote, quoteVerified: draft.feeAmount.quoteVerified !== false });
  }
  return rows;
}

function DraftExtrasSummary({ draft }: { draft: UniversityDraftResult }) {
  const ta = useTranslations("universities.aiCatalog");
  return (
    <>
      {draft.requiredDocuments.length > 0 ? <p className="text-foreground"><span className="font-medium">{ta("documentsHeading")}:</span> {draft.requiredDocuments.join(" · ")}</p> : null}
      {draft.programs.length > 0 ? <p className="text-foreground"><span className="font-medium">{ta("programsHeading")}:</span> {draft.programs.map((pr) => pr.name).join(" · ")}</p> : null}
      {draft.unknownFields.length > 0 ? <p className="flex items-start gap-1.5 text-warning-fg"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /><span>{ta("unknownFieldsNote", { fields: draft.unknownFields.join(", ") })}</span></p> : null}
    </>
  );
}

function DraftReviewList({
  rows, draft, appliedKeys, onUseNew,
}: {
  rows: DraftDiffRow[]; draft: UniversityDraftResult; appliedKeys: Record<string, boolean>; onUseNew: (row: DraftDiffRow) => void;
}) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface p-3 text-xs">
      <p className="font-semibold text-foreground">{ta("draftReviewHeading")}</p>
      {rows.map((r) => {
        const isSame = r.oldVal.trim().toLowerCase() === r.newVal.trim().toLowerCase();
        const showConflict = Boolean(r.oldVal && !isSame && !appliedKeys[r.key]);
        return (
          <div key={r.key} className="space-y-1 rounded-control border border-border bg-surface-subtle p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-foreground">{t(r.labelKey)} <Badge tone="info">{ta("aiBadge")}</Badge></span>
              {(!appliedKeys[r.key] && (showConflict || !r.quoteVerified)) ? <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => onUseNew(r)}>{ta("useNewValue")}</Button> : null}
            </div>
            {showConflict ? <div className="grid grid-cols-1 gap-1 sm:grid-cols-2"><p className="text-muted-foreground">{ta("oldValueLabel")}: {r.oldVal}</p><p className="text-foreground">{ta("newValueLabel")}: {r.newVal}</p></div> : <p className="text-foreground">{r.newVal}</p>}
            {!r.quoteVerified ? <p className="font-medium text-warning-fg">{ta("quoteNotFoundWarning")}</p> : r.quote ? <p className="italic text-muted-foreground">“{r.quote}”</p> : null}
          </div>
        );
      })}
      <DraftExtrasSummary draft={draft} />
    </div>
  );
}

export function FillFromTextPanel(p: {
  initialText?: string; initialEmailSender?: string | null; initialEmailSenderName?: string | null;
  currentValues: DraftTextFieldKeyMap & { countryLabel: string; feeLabel: string };
  onApplyField: (key: keyof DraftTextFieldKeyMap, value: string) => void;
  onApplyCountry: (countryId: string) => void;
  onApplyFee: (amountMinor: number, currency: string) => void;
  onApplyRelations: (patch: { levelIds: string[]; studyFieldIds: string[]; requiredDocuments: string[]; programs: Array<{ name: string; level: string | null }> }) => void;
}) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  const locale = useLocale() as AppLocale;
  const [text, setText] = React.useState(p.initialText ?? "");
  const [busy, setBusy] = React.useState(false); const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<UniversityDraftResult | null>(null); const [appliedKeys, setAppliedKeys] = React.useState<Record<string, boolean>>({});

  const applyRow = (r: DraftDiffRow, d: UniversityDraftResult) => {
    if (r.key === "countryId") { if (d.countryId) p.onApplyCountry(d.countryId); }
    else if (r.key === "fee" && d.feeAmount.value !== null) {
      const cur = (d.feeCurrency.value ?? "EUR").toUpperCase();
      p.onApplyFee(Math.round(d.feeAmount.value * 10 ** currencyDecimals(cur)), cur);
    } else if (r.key !== "fee") p.onApplyField(r.key, r.newVal);
    setAppliedKeys((prev) => ({ ...prev, [r.key]: true }));
  };

  const handleExtract = async () => {
    setBusy(true); setErrorKey(null); setDraft(null); setAppliedKeys({});
    const res = await extractUniversityFromTextAction({ pastedText: text, locale });
    setBusy(false);
    if (!res.ok || !res.draft) return setErrorKey(res.errorKey ?? "actionFailed");
    setDraft(res.draft);
    const applied: Record<string, boolean> = {};
    for (const r of buildDiffRows(res.draft, p.currentValues)) {
      if (!r.oldVal.trim() && r.quoteVerified) { applyRow(r, res.draft); applied[r.key] = true; }
    }
    p.onApplyRelations({ levelIds: res.draft.levelIds, studyFieldIds: res.draft.matchedFieldIds, requiredDocuments: res.draft.requiredDocuments, programs: res.draft.programs });
    setAppliedKeys(applied);
  };

  return (
    <Card className="border-primary-border bg-primary-subtle">
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Sparkles className="size-4 text-primary" aria-hidden="true" /><span>{ta("fillFromTextTitle")}</span><Badge tone="info">{ta("aiBadge")}</Badge></CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">{ta("fillFromTextHint")}</p>
        {p.initialEmailSender ? <p className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 text-xs text-foreground"><Mail className="size-3.5 text-primary" aria-hidden="true" /><span>{ta("fromEmailHint", { sender: [p.initialEmailSenderName, p.initialEmailSender].filter(Boolean).join(" · ") })}</span></p> : null}
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={30_000} placeholder={ta("pastePlaceholder")} aria-label={ta("pastePlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
        <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" disabled={busy || text.trim().length < 10} onClick={() => void handleExtract()}><Sparkles className="size-3.5" aria-hidden="true" /><span>{busy ? ta("extracting") : ta("extractButton")}</span></Button><span dir="ltr" className="text-xs tabular-nums text-muted-foreground">{text.length} / 30 000</span></div>
        {errorKey ? <p role="alert" className="text-xs font-medium text-danger-fg">{ta.has(`errors.${errorKey}`) ? ta(`errors.${errorKey}`) : t("errors.actionFailed")}</p> : null}
        {draft ? <DraftReviewList rows={buildDiffRows(draft, p.currentValues)} draft={draft} appliedKeys={appliedKeys} onUseNew={(r) => applyRow(r, draft)} /> : null}
      </CardContent>
    </Card>
  );
}

export function DuplicateWarningBanner({
  duplicates, onProceed, bannerRef,
}: {
  duplicates: Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }>;
  onProceed: () => void; bannerRef?: React.Ref<HTMLDivElement>;
}) {
  const ta = useTranslations("universities.aiCatalog");
  if (duplicates.length === 0) return null;
  return (
    <div ref={bannerRef} tabIndex={-1} role="alert" className="space-y-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <p className="font-semibold">{ta("duplicateWarningTitle")}</p>
      <ul className="space-y-1">
        {duplicates.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{d.name} ({ta(`dupReasons.${d.reason}`)})</span>
            <Link href={`/universities/${d.id}`} className="font-medium text-primary hover:underline">{ta("openExisting")}</Link>
          </li>
        ))}
      </ul>
      <Button type="button" size="sm" variant="outline" onClick={onProceed} className="bg-surface text-foreground">{ta("addAnyway")}</Button>
    </div>
  );
}
