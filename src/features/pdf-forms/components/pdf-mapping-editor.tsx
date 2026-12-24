"use client";

import * as React from "react";
import { Plus, Save, Sparkles, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { remapTemplateWithAiAction, saveTemplateMappingAction } from "../actions";
import type { MappingStatus, PdfFormFieldBox } from "../types";
import { PdfBoxInspector } from "./pdf-box-inspector";
import { PdfEditorCanvas } from "./pdf-editor-canvas";

function EditorToolbar(p: { page: number; pageCount: number; zoom: number; canUndo: boolean; saving: boolean; remapping: boolean; onPage: (n: number) => void; onZoom: (z: number) => void; onUndo: () => void; onRemap: () => void; onAdd: () => void; onSave: () => void }) {
  const t = useTranslations("pdfForms.editor");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={p.page <= 0} onClick={() => p.onPage(p.page - 1)}>{t("prevPage")}</Button>
        <span className="text-sm text-muted-foreground">{t("pageIndicator", { current: p.page + 1, total: p.pageCount })}</span>
        <Button type="button" size="sm" variant="outline" disabled={p.page >= p.pageCount - 1} onClick={() => p.onPage(p.page + 1)}>{t("nextPage")}</Button>
        <Button type="button" size="sm" variant="ghost" aria-label={t("zoomOut")} onClick={() => p.onZoom(Math.max(0.6, Math.round((p.zoom - 0.2) * 10) / 10))}><ZoomOut className="size-3.5" aria-hidden="true" /></Button>
        <span className="text-xs text-muted-foreground">{Math.round(p.zoom * 100)}%</span>
        <Button type="button" size="sm" variant="ghost" aria-label={t("zoomIn")} onClick={() => p.onZoom(Math.min(2, Math.round((p.zoom + 0.2) * 10) / 10))}><ZoomIn className="size-3.5" aria-hidden="true" /></Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={!p.canUndo} onClick={p.onUndo} aria-label={t("undo")}><Undo2 className="size-3.5" aria-hidden="true" /></Button>
        <Button type="button" size="sm" variant="outline" disabled={p.remapping} onClick={p.onRemap}><Sparkles className="size-3.5" aria-hidden="true" /><span>{t("askAiAgain")}</span></Button>
        <Button type="button" size="sm" variant="outline" onClick={p.onAdd}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addBox")}</span></Button>
        <Button type="button" size="sm" disabled={p.saving} onClick={p.onSave}><Save className="size-3.5" aria-hidden="true" /><span>{t("saveMapping")}</span></Button>
      </div>
    </div>
  );
}

function makeDuplicateBox(selected: PdfFormFieldBox): PdfFormFieldBox {
  const id = `box-${Date.now()}`;
  return { ...selected, id, fieldName: id, x: Math.min(0.95 - selected.width, selected.x + 0.02), y: Math.min(0.95 - selected.height, selected.y + 0.02) };
}

export function PdfMappingEditor(p: { templateId: string; pageCount: number; initialMapping: PdfFormFieldBox[]; onSaved: (next: PdfFormFieldBox[], status?: MappingStatus, error?: string | null) => void }) {
  const t = useTranslations("pdfForms.editor");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [page, setPage] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [boxes, setBoxes] = React.useState<PdfFormFieldBox[]>(p.initialMapping);
  const [history, setHistory] = React.useState<PdfFormFieldBox[][]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(p.initialMapping[0]?.id ?? null);
  const [busy, setBusy] = React.useState<"saving" | "remapping" | null>(null);
  const selected = boxes.find((b) => b.id === selectedId) ?? null;
  const pushUndo = () => setHistory((prev) => [...prev.slice(-19), boxes]);
  const patchBox = (id: string, patch: Partial<PdfFormFieldBox>) => setBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  async function save() {
    setBusy("saving");
    const res = await saveTemplateMappingAction({ templateId: p.templateId, mapping: boxes, locale });
    setBusy(null);
    if (res.errorKey) return toast({ title: t(res.errorKey === "forbidden" ? "forbiddenError" : "saveError"), tone: "danger" });
    toast({ title: t("savedToast"), tone: "success" }); p.onSaved(boxes, boxes.length > 0 ? "ready" : "pending", null);
  }

  async function askAiAgain(confirmOverwrite = false) {
    setBusy("remapping");
    const res = await remapTemplateWithAiAction({ templateId: p.templateId, confirmOverwrite, locale });
    setBusy(null);
    if (res.needsConfirmation && window.confirm(t("confirmOverwriteMapping"))) return askAiAgain(true);
    if (res.errorKey) return toast({ title: res.mappingError || t("remapError"), tone: "danger" });
    if (res.mapping) { pushUndo(); setBoxes(res.mapping); setSelectedId(res.mapping[0]?.id ?? null); p.onSaved(res.mapping, res.mappingStatus, null); toast({ title: t("remappedToast"), tone: "success" }); }
  }

  return (
    <div className="space-y-3">
      <EditorToolbar
        page={page} pageCount={p.pageCount} zoom={zoom} canUndo={history.length > 0} saving={busy === "saving"} remapping={busy === "remapping"}
        onPage={setPage} onZoom={setZoom} onUndo={() => setHistory((prev) => { if (!prev.length) return prev; setBoxes(prev[prev.length - 1]); return prev.slice(0, -1); })}
        onRemap={() => askAiAgain(false)} onSave={save}
        onAdd={() => { pushUndo(); const id = `box-${Date.now()}`; setBoxes((prev) => [...prev, { id, fieldName: id, label: t("newBoxLabel"), fieldType: "text", page, x: 0.1, y: 0.1, width: 0.25, height: 0.04, dataKey: null }]); setSelectedId(id); }}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PdfEditorCanvas templateId={p.templateId} page={page} zoom={zoom} boxes={boxes} selectedId={selectedId} onSelect={setSelectedId} onCommitStart={pushUndo} onPatchBox={patchBox} />
        <PdfBoxInspector selected={selected} onPatch={(patch) => { if (selected) { pushUndo(); patchBox(selected.id, patch); } }} onDuplicate={() => { if (!selected) return; pushUndo(); const copy = makeDuplicateBox(selected); setBoxes((prev) => [...prev, copy]); setSelectedId(copy.id); }} onDelete={() => { if (!selected) return; pushUndo(); setBoxes((prev) => prev.filter((b) => b.id !== selected.id)); setSelectedId(null); }} />
      </div>
    </div>
  );
}
