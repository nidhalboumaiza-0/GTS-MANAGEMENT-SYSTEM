"use client";

import * as React from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Plus, RefreshCw, Save, Split, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveVisaListAction, splitVisaSharedListAction, syncVisaOpenFilesAction } from "../requirements-hub-actions";
import type { HubVisaReqItem, HubVisaTypeItem, OpenFilesImpactSummary, RequirementsHubData } from "../requirements-hub-types";
import { getConfigLocalizedName, type ConfigLevel } from "../types";
import { VerificationBar } from "./hub-verification-bar";
import { HubVisaFactsCard } from "./hub-visa-facts-card";

interface DraftVisaRow { documentTypeId: string; needsTranslation: boolean; legalisationOrApostille: boolean; appliesTo: string; appliesToLevels: string[]; sourceLabel: string; notes: string }
const ALL_LEVEL_CODES = ["licence", "master", "ingenieur", "doctorat"] as const;
const toDraftVisa = (reqs: HubVisaReqItem[]): DraftVisaRow[] => reqs.map((r) => ({
  documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, legalisationOrApostille: Boolean(r.legalisationOrApostille),
  appliesTo: r.appliesTo, appliesToLevels: r.appliesToLevels ?? (r.appliesTo === "all" ? [...ALL_LEVEL_CODES] : [r.appliesTo === "doctorate" ? "doctorat" : r.appliesTo]),
  sourceLabel: r.sourceLabel ?? "", notes: r.notes ?? "",
}));

function VisaReqEditorRow(p: { row: DraftVisaRow; idx: number; total: number; name: string; levels: ConfigLevel[]; locale: AppLocale; onPatch: (patch: Partial<DraftVisaRow>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  const t = useTranslations("config.hub");
  const toggleLevel = (code: string) => {
    const next = p.row.appliesToLevels.includes(code) ? p.row.appliesToLevels.filter((c) => c !== code) : [...p.row.appliesToLevels, code];
    p.onPatch({ appliesToLevels: next, appliesTo: next.length === ALL_LEVEL_CODES.length ? "all" : (next[0] ?? "all") });
  };
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1"><p className="text-sm font-medium text-foreground">{p.name}</p>{p.row.sourceLabel ? <p dir="ltr" className="text-xs text-muted-foreground">{t("sourceLine", { text: p.row.sourceLabel })}</p> : null}</div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" disabled={p.idx === 0} aria-label={t("moveUp")} onClick={() => p.onMove(-1)}><ArrowUp className="size-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" disabled={p.idx === p.total - 1} aria-label={t("moveDown")} onClick={() => p.onMove(1)}><ArrowDown className="size-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} className="text-danger-fg hover:bg-danger-bg" onClick={p.onRemove}><Trash2 className="size-3.5" /></Button>
        </div>
      </div>
      <Input value={p.row.notes} onChange={(e) => p.onPatch({ notes: e.target.value })} placeholder={t("notePlaceholder")} className="h-8 text-xs" />
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 sm:min-h-0"><input type="checkbox" checked={p.row.needsTranslation} onChange={(e) => p.onPatch({ needsTranslation: e.target.checked })} className="size-4 accent-primary" /><span>{t("translationShort")}</span></label>
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 sm:min-h-0"><input type="checkbox" checked={p.row.legalisationOrApostille} onChange={(e) => p.onPatch({ legalisationOrApostille: e.target.checked })} className="size-4 accent-primary" /><span>{t("legalisationShort")}</span></label>
        <span className="text-muted-foreground">{t("levelsLabel")}:</span>
        {p.levels.map((lv) => <label key={lv.id} className="inline-flex min-h-touch cursor-pointer items-center gap-1 sm:min-h-0"><input type="checkbox" checked={p.row.appliesToLevels.includes(lv.code)} onChange={() => toggleLevel(lv.code)} className="size-3.5 accent-primary" /><span>{getConfigLocalizedName(lv, p.locale)}</span></label>)}
      </div>
    </li>
  );
}

function RawSourcePanel({ visa }: { visa: HubVisaTypeItem }) {
  const t = useTranslations("config.hub");
  return (
    <Card className="bg-surface-subtle">
      <CardHeader className="pb-2"><CardTitle className="text-sm">{t("rawSourceTitle", { count: visa.rawRequiredDocuments.length })}</CardTitle></CardHeader>
      <CardContent>
        {visa.rawRequiredDocuments.length === 0 ? <p className="text-xs text-muted-foreground">{t("rawSourceEmpty")}</p> : (
          <ul dir="ltr" className="list-disc space-y-1.5 ps-4 text-xs text-foreground">{visa.rawRequiredDocuments.map((d, i) => <li key={`${visa.id}-raw-${i}`}><span className="font-medium">{d.name}</span>{d.appliesTo ? <span className="ms-1 text-muted-foreground">({d.appliesTo})</span> : null}{d.translationRequired ? <Badge tone="info" className="ms-1 text-xs">{t("translationShort")}</Badge> : null}{d.details ? <p className="text-muted-foreground">{d.details}</p> : null}</li>)}</ul>
        )}
      </CardContent>
    </Card>
  );
}

function useVisaEditorActions(visa: HubVisaTypeItem, locale: AppLocale) {
  const t = useTranslations("config.hub");
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = React.useState<DraftVisaRow[]>(() => toDraftVisa(visa.requirements));
  const [addTypeId, setAddTypeId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [impact, setImpact] = React.useState<OpenFilesImpactSummary | null>(null);
  const handleSave = async () => {
    setSaving(true);
    const res = await saveVisaListAction({ visaTypeId: visa.id, locale, items: rows.map((r, idx) => ({ documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, legalisationOrApostille: r.legalisationOrApostille, appliesTo: r.appliesToLevels.length === ALL_LEVEL_CODES.length ? "all" : (r.appliesToLevels[0] ?? "all"), appliesToLevels: r.appliesToLevels.length === ALL_LEVEL_CODES.length ? null : r.appliesToLevels, sourceLabel: r.sourceLabel.trim() || null, notes: r.notes.trim() || null, sortOrder: idx + 1 })) });
    setSaving(false);
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("toasts.visaSaved"), tone: "success" }); router.refresh();
  };
  const handleSplit = async () => {
    const res = await splitVisaSharedListAction({ visaTypeId: visa.id, locale });
    if (!res.ok) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("toasts.visaSplit"), tone: "success" }); router.refresh();
  };
  const handlePreviewSync = async () => {
    const res = await syncVisaOpenFilesAction({ visaTypeId: visa.id, dryRun: true, locale });
    if (!res.ok || !res.impact) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    setImpact(res.impact);
  };
  const handleConfirmSync = async () => {
    const res = await syncVisaOpenFilesAction({ visaTypeId: visa.id, dryRun: false, locale }); setImpact(null);
    if (!res.ok || !res.impact) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t("toasts.appliedOpenFiles", { files: res.impact.affectedOpenFiles, added: res.impact.added }), tone: "success" }); router.refresh();
  };
  return { rows, setRows, addTypeId, setAddTypeId, saving, impact, setImpact, handleSave, handleSplit, handlePreviewSync, handleConfirmSync };
}

export function VisaEditorBody({ visa, data, locale }: { visa: HubVisaTypeItem; data: RequirementsHubData; locale: AppLocale }) {
  const t = useTranslations("config.hub");
  const s = useVisaEditorActions(visa, locale);
  const dtMap = new Map(data.documentTypes.map((d) => [d.id, d]));
  const isSharedChild = Boolean(visa.docsSourceVisaTypeId);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <CardTitle className="text-base">{visa.visaName || visa.visaType}</CardTitle>
            {!isSharedChild ? <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void s.handlePreviewSync()}><RefreshCw className="size-3.5" aria-hidden="true" /><span>{t("applyOpenVisaFiles", { count: visa.openFilesCount })}</span></Button><Button type="button" size="sm" disabled={s.saving} onClick={() => void s.handleSave()}><Save className="size-3.5" aria-hidden="true" /><span>{s.saving ? t("saving") : t("save")}</span></Button></div> : null}
          </div>
          <VerificationBar meta={visa.verification} listKind="visa" visaTypeId={visa.id} />
          {isSharedChild ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg"><span className="inline-flex items-center gap-1.5"><AlertTriangle className="size-4 shrink-0" aria-hidden="true" />{t("sharedChildWarning")}</span><Button type="button" variant="outline" size="sm" onClick={() => void s.handleSplit()}><Split className="size-3.5" aria-hidden="true" /><span>{t("splitListButton")}</span></Button></div> : null}
          {visa.dependentVisaNames.length > 0 ? <div className="rounded-control border border-info-border bg-info-bg p-3 text-xs text-info-fg">{t("sharedParentWarning", { targets: visa.dependentVisaNames.join(", ") })}</div> : null}
        </CardHeader>
        {!isSharedChild ? (
          <CardContent className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="space-y-3 xl:col-span-7">
              <ul className="divide-y divide-border">{s.rows.map((r, idx) => <VisaReqEditorRow key={`${r.documentTypeId}-${idx}`} row={r} idx={idx} total={s.rows.length} name={dtMap.get(r.documentTypeId) ? getConfigLocalizedName(dtMap.get(r.documentTypeId)!, locale) : r.documentTypeId} levels={data.levels.filter((l) => l.isActive)} locale={locale} onPatch={(patch) => s.setRows((p) => p.map((it, i) => (i === idx ? { ...it, ...patch } : it)))} onMove={(dir) => s.setRows((p) => { const n = [...p]; [n[idx], n[idx + dir]] = [n[idx + dir], n[idx]]; return n; })} onRemove={() => s.setRows((p) => p.filter((_, i) => i !== idx))} />)}</ul>
              <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
                <Combobox id="visa-add-doc" value={s.addTypeId} onValueChange={s.setAddTypeId} options={data.documentTypes.filter((d) => d.isActive).map((d) => ({ value: d.id, label: getConfigLocalizedName(d, locale) }))} placeholder={t("addDocPlaceholder")} searchPlaceholder={t("searchDocPlaceholder")} className="flex-1" />
                <Button type="button" variant="outline" size="sm" disabled={!s.addTypeId} onClick={() => { if (s.addTypeId) { s.setRows((p) => [...p, { documentTypeId: s.addTypeId, needsTranslation: false, legalisationOrApostille: false, appliesTo: "all", appliesToLevels: [...ALL_LEVEL_CODES], sourceLabel: "", notes: "" }]); s.setAddTypeId(""); } }}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addDocButton")}</span></Button>
              </div>
            </div>
            <div className="xl:col-span-5"><RawSourcePanel visa={visa} /></div>
          </CardContent>
        ) : null}
      </Card>
      <HubVisaFactsCard key={visa.id} visa={visa} />
      <ConfirmDialog open={s.impact !== null} onOpenChange={(o) => { if (!o) s.setImpact(null); }} title={t("applyPreviewTitle")} description={s.impact ? t("applyPreviewDesc", { files: s.impact.affectedOpenFiles, added: s.impact.added, removed: s.impact.removed, kept: s.impact.keptOptional }) : ""} confirmLabel={t("applyConfirm")} onConfirm={() => void s.handleConfirmSync()} />
    </div>
  );
}
