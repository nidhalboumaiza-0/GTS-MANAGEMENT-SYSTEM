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
import { currencyDecimals } from "../fee-currency";

export interface DraftTextFieldKeyMap {
  name: string; city: string; websiteUrl: string; applicationUrl: string; howToApply: string; languageRequirement: string;
}

interface DraftDiffRow {
  key: keyof DraftTextFieldKeyMap | "countryId" | "fee";
  labelKey: string; oldVal: string; newVal: string; quote: string | null; quoteVerified: boolean;
  missingCountry?: boolean; missingCurrency?: boolean;
}

function buildDiffRows(draft: UniversityDraftResult, current: DraftTextFieldKeyMap & { countryLabel: string; feeLabel: string }): DraftDiffRow[] {
  const rows: DraftDiffRow[] = [];
  const scalars: Array<[keyof DraftTextFieldKeyMap, string, { value: string | null; quote: string | null; quoteVerified?: boolean }]> = [
    ["name", "form.nameLabel", draft.name], ["city", "form.cityLabel", draft.city],
    ["websiteUrl", "form.websiteLabel", draft.websiteUrl], ["applicationUrl", "form.applicationUrlLabel", draft.applicationUrl],
    ["howToApply", "detail.howToApply", draft.howToApply], ["languageRequirement", "detail.languageRequirement", draft.languageRequirement],
  ];
  for (const [key, labelKey, e] of scalars) {
    if (e.value) rows.push({ key, labelKey, oldVal: current[key] ?? "", newVal: e.value, quote: e.quote, quoteVerified: e.quoteVerified !== false });
  }
  if (draft.countryName.value) rows.push({ key: "countryId", labelKey: "form.countryLabel", oldVal: current.countryLabel, newVal: draft.countryName.value, quote: draft.countryName.quote, quoteVerified: draft.countryName.quoteVerified !== false, missingCountry: !draft.countryId });
  if (draft.feeAmount.value !== null) {
    const cur = draft.feeCurrency.value;
    rows.push({ key: "fee", labelKey: "aiCatalog.feeLabel", oldVal: current.feeLabel, newVal: cur ? `${draft.feeAmount.value} ${cur}` : `${draft.feeAmount.value}`, quote: draft.feeAmount.quote, quoteVerified: draft.feeAmount.quoteVerified !== false, missingCurrency: !cur });
  }
  return rows;
}

function DraftSelectableLists(p: {
  draft: UniversityDraftResult; checkedDocs: Record<number, boolean>; checkedPrograms: Record<number, boolean>;
  onToggleDoc: (idx: number) => void; onToggleProgram: (idx: number) => void;
}) {
  const ta = useTranslations("universities.aiCatalog");
  return (
    <div className="space-y-2">
      {p.draft.requiredDocuments.length > 0 ? (
        <div className="space-y-1">
          <p className="font-medium text-foreground">{ta("documentsHeading")}</p>
          <ul className="space-y-1">
            {p.draft.requiredDocuments.map((doc, idx) => (
              <li key={`${idx}-${doc}`}><label className="inline-flex cursor-pointer items-center gap-2 text-foreground"><input type="checkbox" checked={Boolean(p.checkedDocs[idx])} onChange={() => p.onToggleDoc(idx)} className="size-3.5 accent-primary" /><span>{doc}</span></label></li>
            ))}
          </ul>
        </div>
      ) : null}
      {p.draft.programs.length > 0 ? (
        <div className="space-y-1">
          <p className="font-medium text-foreground">{ta("programsHeading")}</p>
          <ul className="space-y-1.5">
            {p.draft.programs.map((pr, idx) => (
              <li key={`${idx}-${pr.name}`} className="space-y-0.5 rounded-control border border-border bg-surface-subtle p-1.5">
                <label className="inline-flex cursor-pointer flex-wrap items-center gap-2 text-foreground"><input type="checkbox" checked={Boolean(p.checkedPrograms[idx])} onChange={() => p.onToggleProgram(idx)} className="size-3.5 accent-primary" /><span className="font-medium">{pr.name}</span>{pr.level ? <Badge tone="neutral">{pr.level}</Badge> : null}</label>
                {pr.quoteVerified === false ? <p className="ps-5 font-medium text-warning-fg">{ta("quoteNotFoundWarning")}</p> : pr.quote ? <p className="ps-5 italic text-muted-foreground">“{pr.quote}”</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {p.draft.unknownFields.length > 0 ? <p className="flex items-start gap-1.5 text-warning-fg"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /><span>{ta("unknownFieldsNote", { fields: p.draft.unknownFields.join(", ") })}</span></p> : null}
    </div>
  );
}

function DraftQuoteLine({ quote, verified }: { quote: string | null; verified: boolean }) {
  const ta = useTranslations("universities.aiCatalog");
  if (!verified) return <p className="font-medium text-warning-fg">{ta("quoteNotFoundWarning")}</p>;
  return quote ? <p className="italic text-muted-foreground">“{quote}”</p> : null;
}

function DraftDiffRowCard({ row, applied, onUseNew }: { row: DraftDiffRow; applied: boolean; onUseNew: (r: DraftDiffRow) => void }) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  const isSame = row.oldVal.trim().toLowerCase() === row.newVal.trim().toLowerCase();
  const showConflict = Boolean(row.oldVal && !isSame && !applied);
  const canApply = !row.missingCountry && !row.missingCurrency && !applied && (showConflict || !row.quoteVerified);
  return (
    <div className="space-y-1 rounded-control border border-border bg-surface-subtle p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-foreground">{t(row.labelKey)} <Badge tone="info">{ta("aiBadge")}</Badge></span>
        {canApply ? <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => onUseNew(row)}>{ta("useNewValue")}</Button> : null}
      </div>
      {showConflict ? <div className="grid grid-cols-1 gap-1 sm:grid-cols-2"><p className="text-muted-foreground">{ta("oldValueLabel")}: {row.oldVal}</p><p className="text-foreground">{ta("newValueLabel")}: {row.newVal}</p></div> : <p className="text-foreground">{row.newVal}</p>}
      {row.missingCountry ? <p role="alert" className="font-medium text-warning-fg">{ta("countryNotInListWarning")}</p> : null}
      {row.missingCurrency ? <p role="alert" className="font-medium text-warning-fg">{ta("chooseCurrencyWarning")}</p> : null}
      <DraftQuoteLine quote={row.quote} verified={row.quoteVerified} />
    </div>
  );
}

interface FillFromTextProps {
  initialText?: string; initialEmailSender?: string | null; initialEmailSenderName?: string | null;
  currentValues: DraftTextFieldKeyMap & { countryLabel: string; feeLabel: string };
  onApplyField: (key: keyof DraftTextFieldKeyMap, value: string) => void;
  onApplyCountry: (countryId: string) => void;
  onApplyFee: (amountMinor: number, currency: string | null) => void;
  onApplyRelations: (patch: { levelIds: string[]; studyFieldIds: string[]; requiredDocuments: string[]; programs: Array<{ name: string; level: string | null }> }) => void;
}

function useFillFromText(p: FillFromTextProps) {
  const locale = useLocale() as AppLocale;
  const [text, setText] = React.useState(p.initialText ?? "");
  const [busy, setBusy] = React.useState(false); const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<UniversityDraftResult | null>(null);
  const [appliedKeys, setAppliedKeys] = React.useState<Record<string, boolean>>({});
  const [checkedDocs, setCheckedDocs] = React.useState<Record<number, boolean>>({});
  const [checkedPrograms, setCheckedPrograms] = React.useState<Record<number, boolean>>({});
  const emitRel = (d: UniversityDraftResult, dm: Record<number, boolean>, pm: Record<number, boolean>) =>
    p.onApplyRelations({ levelIds: d.levelIds, studyFieldIds: d.matchedFieldIds, requiredDocuments: d.requiredDocuments.filter((_, i) => Boolean(dm[i])), programs: d.programs.filter((_, i) => Boolean(pm[i])).map((pr) => ({ name: pr.name, level: pr.level })) });
  const applyRow = (r: DraftDiffRow, d: UniversityDraftResult) => {
    if (r.key === "countryId") { if (d.countryId) p.onApplyCountry(d.countryId); }
    else if (r.key === "fee" && d.feeAmount.value !== null && d.feeCurrency.value) p.onApplyFee(Math.round(d.feeAmount.value * 10 ** currencyDecimals(d.feeCurrency.value)), d.feeCurrency.value);
    else if (r.key !== "fee") p.onApplyField(r.key, r.newVal);
    setAppliedKeys((prev) => ({ ...prev, [r.key]: true }));
  };
  const handleExtract = async () => {
    setBusy(true); setErrorKey(null); setDraft(null); setAppliedKeys({});
    const res = await extractUniversityFromTextAction({ pastedText: text, locale });
    setBusy(false);
    if (!res.ok || !res.draft) return setErrorKey(res.errorKey ?? "actionFailed");
    const dm = Object.fromEntries(res.draft.requiredDocuments.map((_, i) => [i, true]));
    const pm = Object.fromEntries(res.draft.programs.map((pr, i) => [i, pr.quoteVerified !== false]));
    setDraft(res.draft); setCheckedDocs(dm); setCheckedPrograms(pm);
    const applied: Record<string, boolean> = {};
    for (const r of buildDiffRows(res.draft, p.currentValues)) {
      if (!r.oldVal.trim() && r.quoteVerified && !r.missingCountry && !r.missingCurrency) { applyRow(r, res.draft); applied[r.key] = true; }
    }
    emitRel(res.draft, dm, pm); setAppliedKeys(applied);
  };
  const toggleDoc = (idx: number) => { if (!draft) return; const n = { ...checkedDocs, [idx]: !checkedDocs[idx] }; setCheckedDocs(n); emitRel(draft, n, checkedPrograms); };
  const toggleProgram = (idx: number) => { if (!draft) return; const n = { ...checkedPrograms, [idx]: !checkedPrograms[idx] }; setCheckedPrograms(n); emitRel(draft, checkedDocs, n); };
  return { text, setText, busy, errorKey, draft, appliedKeys, checkedDocs, checkedPrograms, applyRow, handleExtract, toggleDoc, toggleProgram };
}

export function FillFromTextPanel(p: FillFromTextProps) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  const s = useFillFromText(p);
  return (
    <Card className="border-primary-border bg-primary-subtle">
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Sparkles className="size-4 text-primary" aria-hidden="true" /><span>{ta("fillFromTextTitle")}</span><Badge tone="info">{ta("aiBadge")}</Badge></CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">{ta("fillFromTextHint")}</p>
        {p.initialEmailSender ? <p className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 text-xs text-foreground"><Mail className="size-3.5 text-primary" aria-hidden="true" /><span>{ta("fromEmailHint", { sender: [p.initialEmailSenderName, p.initialEmailSender].filter(Boolean).join(" · ") })}</span></p> : null}
        <textarea rows={4} value={s.text} onChange={(e) => s.setText(e.target.value)} maxLength={30_000} placeholder={ta("pastePlaceholder")} aria-label={ta("pastePlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
        <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" disabled={s.busy || s.text.trim().length < 10} onClick={() => void s.handleExtract()}><Sparkles className="size-3.5" aria-hidden="true" /><span>{s.busy ? ta("extracting") : ta("extractButton")}</span></Button><span dir="ltr" className="text-xs tabular-nums text-muted-foreground">{s.text.length} / 30 000</span></div>
        {s.errorKey ? <p role="alert" className="text-xs font-medium text-danger-fg">{ta.has(`errors.${s.errorKey}`) ? ta(`errors.${s.errorKey}`) : t("errors.actionFailed")}</p> : null}
        {s.draft ? (
          <div className="space-y-2 rounded-control border border-border bg-surface p-3 text-xs">
            <p className="font-semibold text-foreground">{ta("draftReviewHeading")}</p>
            {buildDiffRows(s.draft, p.currentValues).map((r) => <DraftDiffRowCard key={r.key} row={r} applied={Boolean(s.appliedKeys[r.key])} onUseNew={(row) => s.applyRow(row, s.draft!)} />)}
            <DraftSelectableLists draft={s.draft} checkedDocs={s.checkedDocs} checkedPrograms={s.checkedPrograms} onToggleDoc={s.toggleDoc} onToggleProgram={s.toggleProgram} />
          </div>
        ) : null}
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
