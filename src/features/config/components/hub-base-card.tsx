"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveBaseRequirementsAction } from "../requirements-hub-actions";
import type { BaseRequirementItem, HubDocTypeItem, ListVerificationMeta } from "../requirements-hub-types";
import { getConfigLocalizedName, type ConfigLevel } from "../types";
import { VerificationBar } from "./hub-verification-bar";

interface DraftBaseRow { documentTypeId: string; levelId: string | null; needsTranslation: boolean; note: string }
const toDraftBase = (items: BaseRequirementItem[]): DraftBaseRow[] =>
  items.map((i) => ({ documentTypeId: i.documentTypeId, levelId: i.levelId, needsTranslation: i.needsTranslation, note: i.note ?? "" }));
const swapItems = <T,>(arr: T[], i: number, j: number): T[] => { const n = [...arr]; [n[i], n[j]] = [n[j], n[i]]; return n; };

function BaseRowItem(p: {
  row: DraftBaseRow; idx: number; total: number; name: string; levels: ConfigLevel[]; locale: AppLocale;
  onPatch: (patch: Partial<DraftBaseRow>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const t = useTranslations("config.hub");
  return (
    <li className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-foreground">{p.name}</p>
        <Input value={p.row.note} onChange={(e) => p.onPatch({ note: e.target.value })} placeholder={t("notePlaceholder")} maxLength={500} className="h-8 text-xs" />
      </div>
      <Select value={p.row.levelId ?? "all"} onValueChange={(v) => p.onPatch({ levelId: v === "all" ? null : v })}>
        <SelectTrigger className="w-full lg:w-36" aria-label={t("scopeLevelLabel")}><SelectValue placeholder={t("allLevels")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("allLevels")}</SelectItem>
          {p.levels.map((l) => <SelectItem key={l.id} value={l.id}>{getConfigLocalizedName(l, p.locale)}</SelectItem>)}
        </SelectContent>
      </Select>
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

function useBaseCardState(items: BaseRequirementItem[]) {
  const t = useTranslations("config.hub");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const saved = React.useMemo(() => toDraftBase(items), [items]);
  const [draft, setDraft] = React.useState<DraftBaseRow[] | null>(null);
  const [addTypeId, setAddTypeId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const rows = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  const patchRows = (fn: (cur: DraftBaseRow[]) => DraftBaseRow[]) => setDraft((prev) => fn(prev ?? saved));
  const handleAdd = () => {
    if (!addTypeId || rows.some((r) => r.documentTypeId === addTypeId && r.levelId === null)) return;
    patchRows((prev) => [...prev, { documentTypeId: addTypeId, levelId: null, needsTranslation: false, note: "" }]);
    setAddTypeId("");
  };
  const handleSave = async () => {
    setSaving(true);
    const res = await saveBaseRequirementsAction({
      items: rows.map((r, idx) => ({ documentTypeId: r.documentTypeId, levelId: r.levelId, needsTranslation: r.needsTranslation, note: r.note.trim() || null, sortOrder: idx + 1 })),
      locale,
    });
    setSaving(false);
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    setDraft(null);
    toast({ title: t("toasts.baseSaved", { count: res.affectedOpenStudents ?? 0 }), tone: "success" });
    router.refresh();
  };
  return { locale, rows, addTypeId, setAddTypeId, saving, dirty, patchRows, handleAdd, handleSave };
}

export function HubBaseCard(p: { items: BaseRequirementItem[]; verification: ListVerificationMeta | null; documentTypes: HubDocTypeItem[]; levels: ConfigLevel[] }) {
  const t = useTranslations("config.hub");
  const s = useBaseCardState(p.items);
  const dtMap = new Map(p.documentTypes.map((d) => [d.id, d]));
  const activeTypes = p.documentTypes.filter((d) => d.isActive);
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1"><CardTitle>{t("baseTitle")}</CardTitle><p className="text-sm text-muted-foreground">{t("baseDescription")}</p></div>
          <Button type="button" size="sm" disabled={s.saving || !s.dirty} onClick={() => void s.handleSave()}><Save className="size-3.5" aria-hidden="true" /><span>{s.saving ? t("saving") : t("save")}</span></Button>
        </div>
        <VerificationBar meta={p.verification} listKind="base" unverifiedLabelKey="toConfirm" />
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y divide-border">
          {s.rows.map((r, idx) => (
            <BaseRowItem
              key={`${r.documentTypeId}-${r.levelId ?? "all"}-${idx}`} row={r} idx={idx} total={s.rows.length}
              name={dtMap.get(r.documentTypeId) ? getConfigLocalizedName(dtMap.get(r.documentTypeId)!, s.locale) : r.documentTypeId}
              levels={p.levels.filter((l) => l.isActive)} locale={s.locale}
              onPatch={(patch) => s.patchRows((arr) => arr.map((it, i) => (i === idx ? { ...it, ...patch } : it)))}
              onMove={(dir) => s.patchRows((arr) => swapItems(arr, idx, idx + dir))}
              onRemove={() => s.patchRows((arr) => arr.filter((_, i) => i !== idx))}
            />
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
          <Combobox id="base-add-doc" value={s.addTypeId} onValueChange={s.setAddTypeId} options={activeTypes.map((d) => ({ value: d.id, label: getConfigLocalizedName(d, s.locale) }))} placeholder={t("addDocPlaceholder")} searchPlaceholder={t("searchDocPlaceholder")} className="flex-1" />
          <Button type="button" variant="outline" size="sm" disabled={!s.addTypeId} onClick={s.handleAdd}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addDocButton")}</span></Button>
        </div>
      </CardContent>
    </Card>
  );
}
