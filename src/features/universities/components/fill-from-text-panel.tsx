"use client";

import * as React from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { extractUniversityFromTextAction } from "../ai-actions";
import type { UniversityDraftResult } from "../ai/schemas";

interface DraftDiffRow {
  key: "name" | "city" | "websiteUrl" | "applicationUrl" | "howToApply" | "languageRequirement";
  labelKey: string;
  oldVal: string;
  newVal: string;
  quote: string | null;
}

function buildDiffRows(draft: UniversityDraftResult, current: Record<DraftDiffRow["key"], string>): DraftDiffRow[] {
  const items: Array<[DraftDiffRow["key"], string, { value: string | null; quote: string | null }]> = [
    ["name", "form.nameLabel", draft.name],
    ["city", "form.cityLabel", draft.city],
    ["websiteUrl", "form.websiteLabel", draft.websiteUrl],
    ["applicationUrl", "form.applicationUrlLabel", draft.applicationUrl],
    ["howToApply", "detail.howToApply", draft.howToApply],
    ["languageRequirement", "detail.languageRequirement", draft.languageRequirement],
  ];
  return items.flatMap(([key, labelKey, entry]) =>
    entry.value ? [{ key, labelKey, oldVal: current[key] ?? "", newVal: entry.value, quote: entry.quote }] : [],
  );
}

function DraftReviewList({
  rows, draft, appliedKeys, onUseNew,
}: {
  rows: DraftDiffRow[]; draft: UniversityDraftResult; appliedKeys: Record<string, boolean>;
  onUseNew: (row: DraftDiffRow) => void;
}) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface p-3 text-xs">
      <p className="font-semibold text-foreground">{ta("draftReviewHeading")}</p>
      {rows.map((r) => (
        <div key={r.key} className="space-y-1 rounded-control border border-border bg-surface-subtle p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-foreground">{t(r.labelKey)} <Badge tone="info">{ta("aiBadge")}</Badge></span>
            {r.oldVal && !appliedKeys[r.key] ? <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => onUseNew(r)}>{ta("useNewValue")}</Button> : null}
          </div>
          {r.oldVal ? <div className="grid grid-cols-1 gap-1 sm:grid-cols-2"><p className="text-muted-foreground">{ta("oldValueLabel")}: {r.oldVal}</p><p className="text-foreground">{ta("newValueLabel")}: {r.newVal}</p></div> : <p className="text-foreground">{r.newVal}</p>}
          {r.quote ? <p className="italic text-muted-foreground">“{r.quote}”</p> : null}
        </div>
      ))}
      {draft.unknownFields.length > 0 ? <p className="flex items-start gap-1.5 text-warning-fg"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /><span>{ta("unknownFieldsNote", { fields: draft.unknownFields.join(", ") })}</span></p> : null}
    </div>
  );
}

export function FillFromTextPanel(p: {
  currentValues: Record<DraftDiffRow["key"], string>;
  onApplyField: (key: DraftDiffRow["key"], value: string) => void;
  onApplyRelations: (patch: { countryId?: string | null; levelIds: string[]; studyFieldIds: string[] }) => void;
}) {
  const t = useTranslations("universities");
  const ta = useTranslations("universities.aiCatalog");
  const locale = useLocale() as AppLocale;
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<UniversityDraftResult | null>(null);
  const [appliedKeys, setAppliedKeys] = React.useState<Record<string, boolean>>({});

  const handleExtract = async () => {
    setBusy(true); setErrorKey(null); setDraft(null); setAppliedKeys({});
    const res = await extractUniversityFromTextAction({ pastedText: text, locale });
    setBusy(false);
    if (!res.ok || !res.draft) return setErrorKey(res.errorKey ?? "actionFailed");
    setDraft(res.draft);
    const autoApplied: Record<string, boolean> = {};
    for (const row of buildDiffRows(res.draft, p.currentValues)) {
      if (!row.oldVal.trim()) { p.onApplyField(row.key, row.newVal); autoApplied[row.key] = true; }
    }
    p.onApplyRelations({ countryId: res.draft.countryId, levelIds: res.draft.levelIds, studyFieldIds: res.draft.matchedFieldIds });
    setAppliedKeys(autoApplied);
  };

  return (
    <Card className="border-primary-border bg-primary-subtle">
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Sparkles className="size-4 text-primary" aria-hidden="true" /><span>{ta("fillFromTextTitle")}</span><Badge tone="info">{ta("aiBadge")}</Badge></CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">{ta("fillFromTextHint")}</p>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={30_000} placeholder={ta("pastePlaceholder")} aria-label={ta("pastePlaceholder")} className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" disabled={busy || text.trim().length < 10} onClick={() => void handleExtract()}><Sparkles className="size-3.5" aria-hidden="true" /><span>{busy ? ta("extracting") : ta("extractButton")}</span></Button>
          <span dir="ltr" className="text-xs tabular-nums text-muted-foreground">{text.length} / 30 000</span>
        </div>
        {errorKey ? <p role="alert" className="text-xs font-medium text-danger-fg">{ta.has(`errors.${errorKey}`) ? ta(`errors.${errorKey}`) : t("errors.actionFailed")}</p> : null}
        {draft ? <DraftReviewList rows={buildDiffRows(draft, p.currentValues)} draft={draft} appliedKeys={appliedKeys} onUseNew={(r) => { p.onApplyField(r.key, r.newVal); setAppliedKeys((prev) => ({ ...prev, [r.key]: true })); }} /> : null}
      </CardContent>
    </Card>
  );
}

export function DuplicateWarningBanner({
  duplicates, onProceed,
}: {
  duplicates: Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }>;
  onProceed: () => void;
}) {
  const ta = useTranslations("universities.aiCatalog");
  if (duplicates.length === 0) return null;
  return (
    <div role="alert" className="space-y-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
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
