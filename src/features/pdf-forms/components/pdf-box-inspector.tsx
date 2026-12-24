"use client";

import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, Copy, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FIXED_PDF_DATA_KEYS, getPdfDataKeyLabelKey } from "../data-keys";
import type { PdfDateFormat, PdfFieldInputType, PdfFormFieldBox } from "../types";

const STEP = 0.005;

function NudgeButtons({ onNudge }: { onNudge: (dx: number, dy: number) => void }) {
  const t = useTranslations("pdfForms.editor");
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t("nudgeGroup")}>
      <Button type="button" size="sm" variant="outline" aria-label={t("moveLeft")} onClick={() => onNudge(-STEP, 0)}><ArrowLeft className="size-3.5" aria-hidden="true" /></Button>
      <Button type="button" size="sm" variant="outline" aria-label={t("moveUp")} onClick={() => onNudge(0, -STEP)}><ArrowUp className="size-3.5" aria-hidden="true" /></Button>
      <Button type="button" size="sm" variant="outline" aria-label={t("moveDown")} onClick={() => onNudge(0, STEP)}><ArrowDown className="size-3.5" aria-hidden="true" /></Button>
      <Button type="button" size="sm" variant="outline" aria-label={t("moveRight")} onClick={() => onNudge(STEP, 0)}><ArrowRight className="size-3.5" aria-hidden="true" /></Button>
    </div>
  );
}

function BoxFormatSection({ selected, onPatch }: { selected: PdfFormFieldBox; onPatch: (patch: Partial<PdfFormFieldBox>) => void }) {
  const t = useTranslations("pdfForms.editor");
  if (selected.fieldType === "checkbox" || selected.fieldType === "radio") {
    return (
      <div>
        <label className="block text-xs text-muted-foreground" htmlFor="box-match">{t("matchValue")}</label>
        <Input id="box-match" value={selected.matchValue ?? ""} onChange={(e) => onPatch({ matchValue: e.target.value || null })} placeholder={t("matchValuePh")} />
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div><label className="block text-xs text-muted-foreground" htmlFor="box-date-fmt">{t("dateFormat")}</label><select id="box-date-fmt" value={selected.dateFormat ?? ""} onChange={(e) => onPatch({ dateFormat: (e.target.value || null) as PdfDateFormat | null })} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-2 text-sm text-foreground"><option value="">{t("defaultFormat")}</option>{(["DD/MM/YYYY", "YYYY-MM-DD", "DDMMYYYY", "DD", "MM", "YYYY"] as const).map((f) => <option key={f} value={f}>{f}</option>)}</select></div>
        <div><label className="block text-xs text-muted-foreground" htmlFor="box-split">{t("splitPart")}</label><select id="box-split" value={selected.splitPart ?? "full"} onChange={(e) => onPatch({ splitPart: (e.target.value || "full") as PdfFormFieldBox["splitPart"] })} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-2 text-sm text-foreground">{(["full", "day", "month", "year", "char"] as const).map((sp) => <option key={sp} value={sp}>{t(`splitParts.${sp}`)}</option>)}</select></div>
      </div>
      {selected.splitPart === "char" ? <div><label className="block text-xs text-muted-foreground" htmlFor="box-char-idx">{t("charIndex")}</label><Input id="box-char-idx" type="number" min="0" max="40" value={selected.charIndex ?? 0} onChange={(e) => onPatch({ charIndex: Math.max(0, Number(e.target.value) || 0) })} placeholder="0" /></div> : null}
    </div>
  );
}

function AdvancedCoordsSection({ selected, onPatch }: { selected: PdfFormFieldBox; onPatch: (patch: Partial<PdfFormFieldBox>) => void }) {
  const t = useTranslations("pdfForms.editor");
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between pt-1 text-xs font-medium text-muted-foreground hover:text-foreground"><span>{t("advancedCoords")}</span><ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" /></button>
      {open ? (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-xs text-muted-foreground" htmlFor="box-x">X (%)</label><Input id="box-x" type="number" step="0.5" min="0" max="100" value={Math.round(selected.x * 1000) / 10} onChange={(e) => onPatch({ x: Math.max(0, Math.min(0.99, Number(e.target.value) / 100)) })} placeholder="10" /></div>
          <div><label className="text-xs text-muted-foreground" htmlFor="box-y">Y (%)</label><Input id="box-y" type="number" step="0.5" min="0" max="100" value={Math.round(selected.y * 1000) / 10} onChange={(e) => onPatch({ y: Math.max(0, Math.min(0.99, Number(e.target.value) / 100)) })} placeholder="10" /></div>
          <div><label className="text-xs text-muted-foreground" htmlFor="box-w">{t("width")}</label><Input id="box-w" type="number" step="0.5" min="1" max="100" value={Math.round(selected.width * 1000) / 10} onChange={(e) => onPatch({ width: Math.max(0.01, Math.min(1, Number(e.target.value) / 100)) })} placeholder="25" /></div>
          <div><label className="text-xs text-muted-foreground" htmlFor="box-h">{t("height")}</label><Input id="box-h" type="number" step="0.5" min="1" max="35" value={Math.round(selected.height * 1000) / 10} onChange={(e) => onPatch({ height: Math.max(0.01, Math.min(0.35, Number(e.target.value) / 100)) })} placeholder="4" /></div>
        </div>
      ) : null}
    </>
  );
}

export function PdfBoxInspector(p: { selected: PdfFormFieldBox | null; onPatch: (patch: Partial<PdfFormFieldBox>) => void; onDuplicate: () => void; onDelete: () => void }) {
  const t = useTranslations("pdfForms.editor");
  const tKeys = useTranslations("pdfForms.dataKeys");
  const { selected } = p;
  if (!selected) return <div className="rounded-control border border-border bg-surface p-3"><p className="text-sm text-muted-foreground">{t("selectBoxHint")}</p></div>;
  return (
    <div className="space-y-2.5 rounded-control border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{t("boxSettings")}</span><div className="flex items-center gap-1"><Button type="button" size="sm" variant="ghost" aria-label={t("duplicateBox")} onClick={p.onDuplicate}><Copy className="size-3.5" aria-hidden="true" /></Button><Button type="button" size="sm" variant="ghost" aria-label={t("deleteBox")} onClick={p.onDelete}><Trash2 className="size-3.5 text-danger" aria-hidden="true" /></Button></div></div>
      <label className="block text-xs text-muted-foreground" htmlFor="box-label">{t("label")}</label>
      <Input id="box-label" value={selected.label} onChange={(e) => p.onPatch({ label: e.target.value })} placeholder={t("labelPh")} />
      <label className="block text-xs text-muted-foreground" htmlFor="box-key">{t("dataKey")}</label>
      <select id="box-key" value={selected.dataKey ?? ""} onChange={(e) => p.onPatch({ dataKey: e.target.value || null })} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-2 text-sm text-foreground"><option value="">{t("unmapped")}</option>{FIXED_PDF_DATA_KEYS.map((k) => <option key={k} value={k}>{tKeys(getPdfDataKeyLabelKey(k))}</option>)}</select>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="block text-xs text-muted-foreground" htmlFor="box-type">{t("fieldType")}</label><select id="box-type" value={selected.fieldType} onChange={(e) => p.onPatch({ fieldType: e.target.value as PdfFieldInputType })} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-2 text-sm text-foreground">{(["text", "checkbox", "radio", "dropdown"] as const).map((ft) => <option key={ft} value={ft}>{t(`fieldTypes.${ft}`)}</option>)}</select></div>
        <div><label className="block text-xs text-muted-foreground" htmlFor="box-font">{t("fontSize")}</label><Input id="box-font" type="number" min="6" max="24" step="0.5" value={selected.fontSize ?? 10} onChange={(e) => p.onPatch({ fontSize: Math.max(6, Math.min(24, Number(e.target.value) || 10)) })} placeholder="10" /></div>
      </div>
      <BoxFormatSection selected={selected} onPatch={p.onPatch} />
      <div className="space-y-1.5 pt-1 text-xs">
        <label className="flex items-center gap-2 text-foreground"><input type="checkbox" checked={Boolean(selected.uppercase)} onChange={(e) => p.onPatch({ uppercase: e.target.checked })} /><span>{t("uppercase")}</span></label>
        <label className="flex items-center gap-2 text-foreground"><input type="checkbox" checked={Boolean(selected.multiline)} onChange={(e) => p.onPatch({ multiline: e.target.checked })} /><span>{t("multiline")}</span></label>
        <label className="flex items-center gap-2 text-foreground"><input type="checkbox" checked={Boolean(selected.studentToComplete)} onChange={(e) => p.onPatch({ studentToComplete: e.target.checked })} /><span>{t("studentToComplete")}</span></label>
      </div>
      <NudgeButtons onNudge={(dx, dy) => p.onPatch({ x: Math.max(0, Math.min(1 - selected.width, selected.x + dx)), y: Math.max(0, Math.min(1 - selected.height, selected.y + dy)) })} />
      <AdvancedCoordsSection selected={selected} onPatch={p.onPatch} />
    </div>
  );
}
