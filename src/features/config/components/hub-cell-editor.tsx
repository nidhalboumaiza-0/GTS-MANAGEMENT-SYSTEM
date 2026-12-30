"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Copy, Info, Plus, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { CountryLabel } from "@/components/ui/country-flag";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveCountryLevelCellAction } from "../requirements-hub-actions";
import type { BaseRequirementItem, HubDocTypeItem, HubRequirementItem, ListVerificationMeta } from "../requirements-hub-types";
import { getConfigLocalizedName, type ConfigCountry, type ConfigLevel } from "../types";
import { VerificationBar } from "./hub-verification-bar";

interface DraftCellRow { documentTypeId: string; needsTranslation: boolean; note: string }
const toDraft = (items: HubRequirementItem[]): DraftCellRow[] =>
  items.map((i) => ({ documentTypeId: i.documentTypeId, needsTranslation: i.needsTranslation, note: i.note ?? "" }));

function computeImpact(saved: DraftCellRow[], draft: DraftCellRow[]) {
  const sIds = new Set(saved.map((r) => r.documentTypeId));
  const dIds = new Set(draft.map((r) => r.documentTypeId));
  return { added: draft.filter((r) => !sIds.has(r.documentTypeId)).length, removed: saved.filter((r) => !dIds.has(r.documentTypeId)).length };
}

function CellRowItem(p: { row: DraftCellRow; idx: number; total: number; name: string; onPatch: (patch: Partial<DraftCellRow>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  const t = useTranslations("config.hub");
  return (
    <li className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-foreground">{p.name}</p>
        <Input value={p.row.note} onChange={(e) => p.onPatch({ note: e.target.value })} placeholder={t("notePlaceholder")} maxLength={500} className="h-8 text-xs" />
      </div>
      <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 text-xs text-foreground sm:min-h-0">
        <input type="checkbox" checked={p.row.needsTranslation} onChange={(e) => p.onPatch({ needsTranslation: e.target.checked })} className="size-4 accent-primary" />
        <span>{t("translationShort")}</span>
      </label>
      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" disabled={p.idx === 0} aria-label={t("moveUp")} onClick={() => p.onMove(-1)}><ArrowUp className="size-3.5" /></Button>
        <Button type="button" variant="ghost" size="icon" disabled={p.idx === p.total - 1} aria-label={t("moveDown")} onClick={() => p.onMove(1)}><ArrowDown className="size-3.5" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} className="text-danger-fg hover:bg-danger-bg" onClick={p.onRemove}><Trash2 className="size-3.5" /></Button>
      </div>
    </li>
  );
}

function useCellEditorState(countryId: string, levelId: string, openCount: number, savedRequirements: HubRequirementItem[]) {
  const t = useTranslations("config.hub");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const saved = React.useMemo(() => toDraft(savedRequirements), [savedRequirements]);
  const [draft, setDraft] = React.useState<{ key: string; rows: DraftCellRow[] } | null>(null);
  const [addTypeId, setAddTypeId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const pairKey = `${countryId}:${levelId}`;
  const rows = draft?.key === pairKey ? draft.rows : saved;
  const dirty = draft?.key === pairKey && JSON.stringify(draft.rows) !== JSON.stringify(saved);
  const patchRows = (fn: (cur: DraftCellRow[]) => DraftCellRow[]) =>
    setDraft((prev) => ({ key: pairKey, rows: fn(prev?.key === pairKey ? prev.rows : saved) }));

  const handleSave = async () => {
    setSaving(true);
    const res = await saveCountryLevelCellAction({
      countryId, levelId, locale,
      items: rows.map((r, idx) => ({ documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, note: r.note.trim() || null, sortOrder: idx + 1 })),
    });
    setSaving(false);
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    setDraft(null);
    toast({ title: t("toasts.cellSaved", { count: res.affectedOpenStudents ?? openCount }), tone: "success" });
    router.refresh();
  };
  return { locale, rows, saved, dirty, addTypeId, setAddTypeId, saving, patchRows, handleSave };
}

export function HubCellEditor(p: {
  country: ConfigCountry; level: ConfigLevel; openCount: number;
  baseRequirements: BaseRequirementItem[]; savedRequirements: HubRequirementItem[];
  verification: ListVerificationMeta | null; documentTypes: HubDocTypeItem[]; onOpenCopy: () => void;
}) {
  const t = useTranslations("config.hub");
  const s = useCellEditorState(p.country.id, p.level.id, p.openCount, p.savedRequirements);
  const dtMap = new Map(p.documentTypes.map((d) => [d.id, d]));
  const baseForLevel = p.baseRequirements.filter((b) => !b.levelId || b.levelId === p.level.id);
  const impact = computeImpact(s.saved, s.rows);
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2"><CountryLabel code={p.country.code} name={getConfigLocalizedName(p.country, s.locale)} size="sm" /><span aria-hidden="true">·</span><span>{getConfigLocalizedName(p.level, s.locale)}</span></CardTitle>
            <p className="text-xs text-muted-foreground">{t("cellOpenCount", { count: p.openCount })}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={p.onOpenCopy}><Copy className="size-3.5" aria-hidden="true" /><span>{t("copyButton")}</span></Button>
            <Button type="button" size="sm" disabled={s.saving || !s.dirty} onClick={() => void s.handleSave()}><Save className="size-3.5" aria-hidden="true" /><span>{s.saving ? t("saving") : t("save")}</span></Button>
          </div>
        </div>
        <VerificationBar meta={p.verification} listKind="country_level" countryId={p.country.id} levelId={p.level.id} />
      </CardHeader>
      <CardContent className="space-y-4">
        {s.dirty ? <div role="status" className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg"><Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{t("impactPreview", { added: impact.added, removed: impact.removed, openFiles: p.openCount })}</span></div> : null}
        <div className="space-y-2 rounded-control border border-border bg-surface-subtle p-3">
          <p className="text-xs font-semibold text-muted-foreground">{t("baseIncludedHeading")}</p>
          <div className="flex flex-wrap gap-1.5">{baseForLevel.map((b) => <Badge key={b.id} tone="info">{dtMap.get(b.documentTypeId) ? getConfigLocalizedName(dtMap.get(b.documentTypeId)!, s.locale) : b.documentTypeId}</Badge>)}</div>
        </div>
        <ul className="divide-y divide-border">
          {s.rows.length === 0 ? <li className="py-4 text-sm text-muted-foreground">{t("emptyCountryListHint")}</li> : null}
          {s.rows.map((r, idx) => (
            <CellRowItem key={r.documentTypeId} row={r} idx={idx} total={s.rows.length} name={dtMap.get(r.documentTypeId) ? getConfigLocalizedName(dtMap.get(r.documentTypeId)!, s.locale) : r.documentTypeId} onPatch={(patch) => s.patchRows((arr) => arr.map((it, i) => (i === idx ? { ...it, ...patch } : it)))} onMove={(dir) => s.patchRows((arr) => { const n = [...arr]; [n[idx], n[idx + dir]] = [n[idx + dir], n[idx]]; return n; })} onRemove={() => s.patchRows((arr) => arr.filter((_, i) => i !== idx))} />
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
          <Combobox id="cell-add-doc" value={s.addTypeId} onValueChange={s.setAddTypeId} options={p.documentTypes.filter((d) => d.isActive && !s.rows.some((r) => r.documentTypeId === d.id)).map((d) => ({ value: d.id, label: getConfigLocalizedName(d, s.locale) }))} placeholder={t("addDocPlaceholder")} searchPlaceholder={t("searchDocPlaceholder")} className="flex-1" />
          <Button type="button" variant="outline" size="sm" disabled={!s.addTypeId} onClick={() => { if (s.addTypeId) { s.patchRows((arr) => [...arr, { documentTypeId: s.addTypeId, needsTranslation: false, note: "" }]); s.setAddTypeId(""); } }}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addDocButton")}</span></Button>
        </div>
      </CardContent>
    </Card>
  );
}
