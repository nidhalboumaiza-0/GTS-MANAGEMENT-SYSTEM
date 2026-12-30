"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveScholarshipListAction, syncScholarshipOpenFilesAction } from "../requirements-hub-actions";
import type { HubScholarshipItem, OpenFilesImpactSummary, RequirementsHubData } from "../requirements-hub-types";
import { getConfigLocalizedName } from "../types";
import { VerificationBar } from "./hub-verification-bar";

interface DraftSchRow { documentTypeId: string; needsTranslation: boolean; legalisationOrApostille: boolean; notes: string }
const toDraftSch = (s: HubScholarshipItem): DraftSchRow[] =>
  s.requirements.map((r) => ({ documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, legalisationOrApostille: Boolean(r.legalisationOrApostille), notes: r.notes ?? "" }));

function useSchEditorState(sch: HubScholarshipItem, locale: AppLocale) {
  const t = useTranslations("config.hub");
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = React.useState<DraftSchRow[]>(() => toDraftSch(sch));
  const [addTypeId, setAddTypeId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [impact, setImpact] = React.useState<OpenFilesImpactSummary | null>(null);
  const handleSave = async () => {
    setSaving(true);
    const res = await saveScholarshipListAction({ scholarshipId: sch.id, locale, items: rows.map((r, idx) => ({ documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, legalisationOrApostille: r.legalisationOrApostille, notes: r.notes.trim() || null, sortOrder: idx + 1 })) });
    setSaving(false);
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("toasts.scholarshipSaved"), tone: "success" }); router.refresh();
  };
  const handlePreviewSync = async () => {
    const res = await syncScholarshipOpenFilesAction({ scholarshipId: sch.id, dryRun: true, locale });
    if (!res.ok || !res.impact) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    setImpact(res.impact);
  };
  const handleConfirmSync = async () => {
    const res = await syncScholarshipOpenFilesAction({ scholarshipId: sch.id, dryRun: false, locale }); setImpact(null);
    if (!res.ok || !res.impact) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("toasts.appliedOpenFiles", { files: res.impact.affectedOpenFiles, added: res.impact.added }), tone: "success" }); router.refresh();
  };
  return { rows, setRows, addTypeId, setAddTypeId, saving, impact, setImpact, handleSave, handlePreviewSync, handleConfirmSync };
}

function ScholarshipEditorBody({ sch, data, locale }: { sch: HubScholarshipItem; data: RequirementsHubData; locale: AppLocale }) {
  const t = useTranslations("config.hub");
  const s = useSchEditorState(sch, locale);
  const dtMap = new Map(data.documentTypes.map((d) => [d.id, d]));
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2"><CardTitle className="text-base">{sch.name}</CardTitle>{sch.requirements.length === 0 ? <Badge tone="neutral">{t("noDocsListed")}</Badge> : null}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void s.handlePreviewSync()}><RefreshCw className="size-3.5" aria-hidden="true" /><span>{t("applyOpenScholarshipFiles", { count: sch.openFilesCount })}</span></Button>
            <Button type="button" size="sm" disabled={s.saving} onClick={() => void s.handleSave()}><Save className="size-3.5" aria-hidden="true" /><span>{s.saving ? t("saving") : t("save")}</span></Button>
          </div>
        </div>
        <VerificationBar meta={sch.verification} listKind="scholarship" scholarshipId={sch.id} />
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y divide-border">
          {s.rows.length === 0 ? <li className="py-4 text-sm text-muted-foreground">{t("noDocsListed")}</li> : null}
          {s.rows.map((r, idx) => (
            <li key={`${r.documentTypeId}-${idx}`} className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3">
              <div className="min-w-0 flex-1 space-y-1"><p className="text-sm font-medium text-foreground">{dtMap.get(r.documentTypeId) ? getConfigLocalizedName(dtMap.get(r.documentTypeId)!, locale) : r.documentTypeId}</p><Input value={r.notes} onChange={(e) => s.setRows((p) => p.map((it, i) => (i === idx ? { ...it, notes: e.target.value } : it)))} placeholder={t("notePlaceholder")} className="h-8 text-xs" /></div>
              <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 text-xs sm:min-h-0"><input type="checkbox" checked={r.legalisationOrApostille} onChange={(e) => s.setRows((p) => p.map((it, i) => (i === idx ? { ...it, legalisationOrApostille: e.target.checked } : it)))} className="size-4 accent-primary" /><span>{t("legalisationShort")}</span></label>
              <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 text-xs sm:min-h-0"><input type="checkbox" checked={r.needsTranslation} onChange={(e) => s.setRows((p) => p.map((it, i) => (i === idx ? { ...it, needsTranslation: e.target.checked } : it)))} className="size-4 accent-primary" /><span>{t("translationShort")}</span></label>
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon" disabled={idx === 0} aria-label={t("moveUp")} onClick={() => s.setRows((p) => { const n = [...p]; [n[idx], n[idx - 1]] = [n[idx - 1], n[idx]]; return n; })}><ArrowUp className="size-3.5" /></Button>
                <Button type="button" variant="ghost" size="icon" disabled={idx === s.rows.length - 1} aria-label={t("moveDown")} onClick={() => s.setRows((p) => { const n = [...p]; [n[idx], n[idx + 1]] = [n[idx + 1], n[idx]]; return n; })}><ArrowDown className="size-3.5" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} className="text-danger-fg hover:bg-danger-bg" onClick={() => s.setRows((p) => p.filter((_, i) => i !== idx))}><Trash2 className="size-3.5" /></Button>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
          <Combobox id="sch-add-doc" value={s.addTypeId} onValueChange={s.setAddTypeId} options={data.documentTypes.filter((d) => d.isActive).map((d) => ({ value: d.id, label: getConfigLocalizedName(d, locale) }))} placeholder={t("addDocPlaceholder")} searchPlaceholder={t("searchDocPlaceholder")} className="flex-1" />
          <Button type="button" variant="outline" size="sm" disabled={!s.addTypeId} onClick={() => { if (s.addTypeId) { s.setRows((p) => [...p, { documentTypeId: s.addTypeId, needsTranslation: false, legalisationOrApostille: false, notes: "" }]); s.setAddTypeId(""); } }}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addDocButton")}</span></Button>
        </div>
      </CardContent>
      <ConfirmDialog open={s.impact !== null} onOpenChange={(o) => { if (!o) s.setImpact(null); }} title={t("applyPreviewTitle")} description={s.impact ? t("applyPreviewDesc", { files: s.impact.affectedOpenFiles, added: s.impact.added, removed: s.impact.removed, kept: s.impact.keptOptional }) : ""} confirmLabel={t("applyConfirm")} onConfirm={() => void s.handleConfirmSync()} />
    </Card>
  );
}

export function HubScholarshipsTab({ data }: { data: RequirementsHubData }) {
  const t = useTranslations("config.hub");
  const locale = useLocale() as AppLocale;
  const [selectedId, setSelectedId] = React.useState(data.scholarships[0]?.id ?? "");
  const active = data.scholarships.find((s) => s.id === selectedId) ?? data.scholarships[0];
  const emptyCount = data.scholarships.filter((s) => s.requirements.length === 0).length;
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-card border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="sch-picker" className="text-sm font-medium text-foreground">{t("scholarshipLabel")}</label><span className="text-xs text-muted-foreground">{t("scholarshipsEmptySummary", { empty: emptyCount, total: data.scholarships.length })}</span></div>
        <Combobox id="sch-picker" value={active?.id ?? ""} onValueChange={setSelectedId} options={data.scholarships.map((s) => ({ value: s.id, label: `${s.name} (${s.requirements.length === 0 ? t("noDocsListed") : s.requirements.length})` }))} placeholder={t("chooseScholarshipPlaceholder")} searchPlaceholder={t("searchScholarshipPlaceholder")} />
      </div>
      {active ? <ScholarshipEditorBody key={active.id} sch={active} data={data} locale={locale} /> : null}
    </div>
  );
}
