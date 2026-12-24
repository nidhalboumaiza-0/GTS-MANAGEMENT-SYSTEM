"use client";

import * as React from "react";
import { SAMPLE_PDF_PREVIEW_VALUES } from "../data-keys";
import type { PdfFormFieldBox } from "../types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function usePdfPageCanvas(templateId: string, page: number, zoom: number) {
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
      const vp = pg.getViewport({ scale: 1.25 * zoom });
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) { canvas.width = vp.width; canvas.height = vp.height; await pg.render({ canvas, canvasContext: ctx, viewport: vp }).promise; }
      await task.destroy();
    }
    render().catch(() => {});
    return () => { cancelled = true; };
  }, [templateId, page, zoom]);
  return canvasRef;
}

interface DragState { boxId: string; mode: "move" | "resize"; startX: number; startY: number; origin: PdfFormFieldBox; }

function previewText(box: PdfFormFieldBox): string {
  if (box.fieldType === "checkbox" || box.fieldType === "radio") return "X";
  const sample = box.dataKey ? SAMPLE_PDF_PREVIEW_VALUES[box.dataKey as keyof typeof SAMPLE_PDF_PREVIEW_VALUES] : undefined;
  return sample ? (box.uppercase ? sample.toUpperCase() : sample) : box.label;
}

function nudgeByKey(key: string, shift: boolean, box: PdfFormFieldBox): Partial<PdfFormFieldBox> | null {
  const step = shift ? 0.02 : 0.004;
  if (key === "ArrowLeft") return { x: clamp(box.x - step, 0, 1 - box.width) };
  if (key === "ArrowRight") return { x: clamp(box.x + step, 0, 1 - box.width) };
  if (key === "ArrowUp") return { y: clamp(box.y - step, 0, 1 - box.height) };
  return key === "ArrowDown" ? { y: clamp(box.y + step, 0, 1 - box.height) } : null;
}

function EditorBoxOverlay(p: { box: PdfFormFieldBox; selected: boolean; onStart: (e: React.PointerEvent, mode: "move" | "resize") => void; onMove: (e: React.PointerEvent) => void; onEnd: () => void; onKey: (e: React.KeyboardEvent) => void }) {
  const { box } = p;
  const tone = p.selected ? "border-primary bg-primary-subtle/75 text-primary shadow-sm" : box.needsCheck ? "border-danger bg-danger-bg/65 text-danger-fg" : "border-warning bg-warning-bg/65 text-warning-fg";
  return (
    <div
      role="button" tabIndex={0} aria-label={box.label}
      onPointerDown={(e) => p.onStart(e, "move")} onPointerMove={p.onMove} onPointerUp={p.onEnd} onKeyDown={p.onKey}
      style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
      className={`absolute flex cursor-move items-center overflow-hidden rounded-sm border text-xs leading-none focus-visible:outline-2 focus-visible:outline-ring ${tone}`}
    >
      <span dir="auto" className="truncate px-1 font-medium">{previewText(box)}</span>
      {p.selected ? <span aria-hidden="true" onPointerDown={(e) => p.onStart(e, "resize")} onPointerMove={p.onMove} onPointerUp={p.onEnd} className="absolute bottom-0 end-0 size-2.5 cursor-nwse-resize rounded-tl-sm bg-primary" /> : null}
    </div>
  );
}

export function PdfEditorCanvas(p: { templateId: string; page: number; zoom: number; boxes: PdfFormFieldBox[]; selectedId: string | null; onSelect: (id: string) => void; onCommitStart: () => void; onPatchBox: (id: string, patch: Partial<PdfFormFieldBox>) => void }) {
  const canvasRef = usePdfPageCanvas(p.templateId, p.page, p.zoom);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<DragState | null>(null);

  function startDrag(e: React.PointerEvent, box: PdfFormFieldBox, mode: "move" | "resize") {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    p.onSelect(box.id); p.onCommitStart();
    dragRef.current = { boxId: box.id, mode, startX: e.clientX, startY: e.clientY, origin: box };
  }

  function moveDrag(e: React.PointerEvent) {
    const d = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!d || !rect || rect.width === 0 || rect.height === 0) return;
    const dx = (e.clientX - d.startX) / rect.width;
    const dy = (e.clientY - d.startY) / rect.height;
    const patch = d.mode === "move"
      ? { x: clamp(d.origin.x + dx, 0, 1 - d.origin.width), y: clamp(d.origin.y + dy, 0, 1 - d.origin.height) }
      : { width: clamp(d.origin.width + dx, 0.012, 1 - d.origin.x), height: clamp(d.origin.height + dy, 0.012, 0.35) };
    p.onPatchBox(d.boxId, patch);
  }

  return (
    <div className="relative overflow-auto rounded-control border border-border bg-surface-subtle lg:col-span-2">
      <div ref={stageRef} className="relative inline-block touch-none select-none">
        <canvas ref={canvasRef} className="block" />
        {p.boxes.filter((b) => b.page === p.page).map((b) => (
          <EditorBoxOverlay
            key={b.id} box={b} selected={p.selectedId === b.id}
            onStart={(e, mode) => startDrag(e, b, mode)} onMove={moveDrag} onEnd={() => { dragRef.current = null; }}
            onKey={(e) => { const patch = nudgeByKey(e.key, e.shiftKey, b); if (patch) { e.preventDefault(); p.onCommitStart(); p.onPatchBox(b.id, patch); } }}
          />
        ))}
      </div>
    </div>
  );
}
