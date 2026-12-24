"use client";

import * as React from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import { saveTemplateMappingAction } from "../actions";
import { FIXED_PDF_DATA_KEYS } from "../data-keys";
import type { PdfFormFieldBox } from "../types";

function BoxInspectorPanel(p: { selected: PdfFormFieldBox | null; onPatch: (patch: Partial<PdfFormFieldBox>) => void; onDelete: () => void }) {
  const t = useTranslations("pdfForms.editor");
  const { selected } = p;
  if (!selected) return <div className="rounded-control border border-border bg-surface p-3"><p className="text-sm text-muted-foreground">{t("selectBoxHint")}</p></div>;
  return (
    <div className="space-y-2.5 rounded-control border border-border bg-surface p-3">
      <div className="flex items-center justify-between"><span className="text-sm font-semibold">{t("boxSettings")}</span><Button type="button" size="sm" variant="ghost" aria-label={t("deleteBox")} onClick={p.onDelete}><Trash2 className="size-3.5 text-danger" aria-hidden="true" /></Button></div>
      <label className="block text-xs text-muted-foreground" htmlFor="box-label">{t("label")}</label>
      <Input id="box-label" value={selected.label} onChange={(e) => p.onPatch({ label: e.target.value })} placeholder={t("labelPh")} />
      <label className="block text-xs text-muted-foreground" htmlFor="box-key">{t("dataKey")}</label>
      <select id="box-key" value={selected.dataKey ?? ""} onChange={(e) => p.onPatch({ dataKey: e.target.value || null })} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-2 text-sm text-foreground"><option value="">{t("unmapped")}</option>{FIXED_PDF_DATA_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="text-xs text-muted-foreground" htmlFor="box-x">X (%)</label><Input id="box-x" type="number" step="0.5" min="0" max="100" value={Math.round(selected.x * 1000) / 10} onChange={(e) => p.onPatch({ x: Math.max(0, Math.min(0.99, Number(e.target.value) / 100)) })} placeholder="10" /></div>
        <div><label className="text-xs text-muted-foreground" htmlFor="box-y">Y (%)</label><Input id="box-y" type="number" step="0.5" min="0" max="100" value={Math.round(selected.y * 1000) / 10} onChange={(e) => p.onPatch({ y: Math.max(0, Math.min(0.99, Number(e.target.value) / 100)) })} placeholder="10" /></div>
        <div><label className="text-xs text-muted-foreground" htmlFor="box-w">{t("width")}</label><Input id="box-w" type="number" step="0.5" min="1" max="100" value={Math.round(selected.width * 1000) / 10} onChange={(e) => p.onPatch({ width: Math.max(0.01, Math.min(1, Number(e.target.value) / 100)) })} placeholder="25" /></div>
        <div><label className="text-xs text-muted-foreground" htmlFor="box-h">{t("height")}</label><Input id="box-h" type="number" step="0.5" min="1" max="30" value={Math.round(selected.height * 1000) / 10} onChange={(e) => p.onPatch({ height: Math.max(0.01, Math.min(0.3, Number(e.target.value) / 100)) })} placeholder="4" /></div>
      </div>
      <label className="flex items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={Boolean(selected.uppercase)} onChange={(e) => p.onPatch({ uppercase: e.target.checked })} /><span>{t("uppercase")}</span></label>
      <label className="flex items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={Boolean(selected.studentToComplete)} onChange={(e) => p.onPatch({ studentToComplete: e.target.checked })} /><span>{t("studentToComplete")}</span></label>
    </div>
  );
}

function usePdfPageCanvas(templateId: string, page: number) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    async function render() {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const task = pdfjs.getDocument({ url: `/api/pdf-forms/templates/${templateId}` });
      const pdf = await task.promise;
      if (cancelled) return;
      const pg = await pdf.getPage(page + 1);
      const vp = pg.getViewport({ scale: 1.35 });
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) { canvas.width = vp.width; canvas.height = vp.height; await pg.render({ canvas, canvasContext: ctx, viewport: vp }).promise; }
      await task.destroy();
    }
    render().catch(() => {});
    return () => { cancelled = true; };
  }, [templateId, page]);
  return canvasRef;
}

export function PdfMappingEditor(p: { templateId: string; pageCount: number; initialMapping: PdfFormFieldBox[]; onSaved: (next: PdfFormFieldBox[]) => void }) {
  const t = useTranslations("pdfForms.editor");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [page, setPage] = React.useState(0);
  const [boxes, setBoxes] = React.useState<PdfFormFieldBox[]>(p.initialMapping);
  const [selectedId, setSelectedId] = React.useState<string | null>(p.initialMapping[0]?.id ?? null);
  const [saving, setSaving] = React.useState(false);
  const canvasRef = usePdfPageCanvas(p.templateId, page);
  const selected = boxes.find((b) => b.id === selectedId) ?? null;

  async function save() {
    setSaving(true);
    const res = await saveTemplateMappingAction({ templateId: p.templateId, mapping: boxes, locale });
    setSaving(false);
    if (res.errorKey) return toast({ title: t("saveError"), tone: "danger" });
    toast({ title: t("savedToast"), tone: "success" }); p.onSaved(boxes);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage((v) => v - 1)}>{t("prevPage")}</Button>
          <span className="text-sm text-muted-foreground">{t("pageIndicator", { current: page + 1, total: p.pageCount })}</span>
          <Button type="button" size="sm" variant="outline" disabled={page >= p.pageCount - 1} onClick={() => setPage((v) => v + 1)}>{t("nextPage")}</Button>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => { const id = `box-${Date.now()}`; setBoxes((prev) => [...prev, { id, fieldName: id, label: t("newBoxLabel"), fieldType: "text", page, x: 0.1, y: 0.1, width: 0.25, height: 0.04, dataKey: null }]); setSelectedId(id); }}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addBox")}</span></Button>
          <Button type="button" size="sm" disabled={saving} onClick={save}><Save className="size-3.5" aria-hidden="true" /><span>{t("saveMapping")}</span></Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="relative overflow-auto rounded-control border border-border bg-surface-subtle lg:col-span-2">
          <div className="relative inline-block">
            <canvas ref={canvasRef} className="block max-w-full" />
            {boxes.filter((b) => b.page === page).map((b) => (
              <button key={b.id} type="button" onClick={() => setSelectedId(b.id)} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.width * 100}%`, height: `${b.height * 100}%` }} className={`absolute rounded-sm border text-xs font-medium leading-none ${selectedId === b.id ? "border-primary bg-primary-subtle/70 text-primary" : "border-warning bg-warning-bg/60 text-warning-fg"}`}><span className="truncate px-0.5">{b.dataKey ?? b.label}</span></button>
            ))}
          </div>
        </div>
        <BoxInspectorPanel selected={selected} onPatch={(patch) => selected && setBoxes((prev) => prev.map((b) => (b.id === selected.id ? { ...b, ...patch } : b)))} onDelete={() => { if (!selected) return; setBoxes((prev) => prev.filter((b) => b.id !== selected.id)); setSelectedId(null); }} />
      </div>
    </div>
  );
}
