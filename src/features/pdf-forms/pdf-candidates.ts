import "server-only";
import {
  buildLineBandAreas,
  CHECKBOX_GLYPH_RE,
  deduplicateOverlappingAreas,
  findNearbyLabel,
  isReservedGeometry,
  mergeSameLineTextItems,
  type ExtractedPdfTextItem,
} from "./pdf-candidate-labels";
import { MAX_PDF_TEMPLATE_PAGES } from "./schemas";
import type { PdfCandidateZone } from "./types";

export type { ExtractedPdfTextItem };
export interface PdfCandidatesResult {
  pageTexts: string[];
  candidates: PdfCandidateZone[];
  scannedPages: number[];
  looksPrefilled: boolean;
  prefillReasons: string[];
}

const PREFILL_EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PREFILL_PASSPORT_RE = /\b[A-Z]{1,2}\d{6,9}\b/;
const PREFILL_PHONE_RE = /\+216[\s.-]?\d{2}[\s.-]?\d{3}[\s.-]?\d{3}/;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function toTopLeftRect(bbox: [number, number, number, number], pw: number, ph: number) {
  return { x: clamp01(bbox[0] / pw), y: clamp01(1 - bbox[3] / ph), width: clamp01((bbox[2] - bbox[0]) / pw), height: clamp01((bbox[3] - bbox[1]) / ph) };
}

function parseGlyphCheckboxes(items: ExtractedPdfTextItem[], pageIdx: number, counter: { n: number }): PdfCandidateZone[] {
  const out: PdfCandidateZone[] = [];
  for (const it of items) {
    if (!CHECKBOX_GLYPH_RE.test(it.str)) continue;
    const side = Math.max(0.012, Math.min(0.024, Math.max(it.width, it.height)));
    const nearbyLabel = findNearbyLabel(items, it.x, it.y, side, side, "checkbox");
    counter.n += 1;
    out.push({ id: `p${pageIdx}-c${counter.n}`, page: pageIdx, kind: "checkbox", x: clamp01(it.x), y: clamp01(it.y), width: side, height: side, nearbyLabel, reserved: isReservedGeometry(pageIdx, it.x, it.y, side, nearbyLabel) });
  }
  return out;
}

function makeAreaFromRect(rect: { x: number; y: number; width: number; height: number }, pageIdx: number, items: ExtractedPdfTextItem[], counter: { n: number }): PdfCandidateZone {
  const topText = items.filter((it) => it.x >= rect.x - 0.005 && it.x < rect.x + rect.width && it.y >= rect.y - 0.002 && it.y < rect.y + Math.min(0.024, rect.height * 0.6) && !CHECKBOX_GLYPH_RE.test(it.str));
  const padTop = topText.length > 0 ? Math.max(...topText.map((t) => t.y + t.height - rect.y)) + 0.003 : 0.003;
  const label = (topText.map((t) => t.str).join(" ").trim() || findNearbyLabel(items, rect.x, rect.y, rect.width, rect.height, "area")).slice(0, 140);
  counter.n += 1;
  return { id: `p${pageIdx}-a${counter.n}`, page: pageIdx, kind: "area", x: clamp01(rect.x + 0.003), y: clamp01(rect.y + padTop), width: clamp01(Math.max(0.02, rect.width - 0.006)), height: Math.max(0.012, rect.height - padTop - 0.002), nearbyLabel: label, reserved: isReservedGeometry(pageIdx, rect.x, rect.y, rect.width, label) };
}

const isSquareShape = (wPt: number, hPt: number) => wPt >= 6 && wPt <= 18 && hPt >= 6 && hPt <= 18 && wPt / hPt >= 0.7 && wPt / hPt <= 1.4;
const isAreaShape = (wPt: number, hPt: number, pw: number) => wPt >= 28 && wPt < pw * 0.92 && hPt >= 12 && hPt < 260 && !(wPt > pw * 0.85 && hPt > 220);

function buildBoxCandidate(rect: { x: number; y: number; width: number; height: number }, wPt: number, hPt: number, pw: number, pageIdx: number, items: ExtractedPdfTextItem[], counter: { n: number }, hLines: Array<{ x: number; y: number; width: number }>): PdfCandidateZone | null {
  if (isSquareShape(wPt, hPt)) {
    const label = findNearbyLabel(items, rect.x, rect.y, rect.width, rect.height, "checkbox");
    counter.n += 1;
    return { id: `p${pageIdx}-c${counter.n}`, page: pageIdx, kind: "checkbox", ...rect, nearbyLabel: label, reserved: isReservedGeometry(pageIdx, rect.x, rect.y, rect.width, label) };
  }
  if (isAreaShape(wPt, hPt, pw)) return makeAreaFromRect(rect, pageIdx, items, counter);
  if (wPt >= 30 && hPt <= 2.5) {
    hLines.push({ x: rect.x, y: rect.y, width: rect.width });
    const areaY = clamp01(rect.y - 0.018);
    const label = findNearbyLabel(items, rect.x, areaY, rect.width, 0.018, "area");
    counter.n += 1;
    return { id: `p${pageIdx}-a${counter.n}`, page: pageIdx, kind: "area", x: rect.x, y: areaY, width: rect.width, height: 0.018, nearbyLabel: label, reserved: isReservedGeometry(pageIdx, rect.x, areaY, rect.width, label) };
  }
  return null;
}

function parseOpPathShapes(params: { ops: { fnArray: number[]; argsArray: unknown[] }; constructPathOp: number; clipOps: Set<number>; pw: number; ph: number; pageIdx: number; items: ExtractedPdfTextItem[]; counter: { n: number } }): PdfCandidateZone[] {
  const out: PdfCandidateZone[] = [];
  const hLines: Array<{ x: number; y: number; width: number }> = [];
  const seen = new Set<string>();
  for (let i = 0; i < params.ops.fnArray.length; i += 1) {
    if (params.ops.fnArray[i] !== params.constructPathOp) continue;
    const args = params.ops.argsArray[i] as [number, Float32Array[], Float32Array | undefined];
    const bb = args?.[2];
    if (!bb || params.clipOps.has(args?.[0])) continue;
    const rect = toTopLeftRect([bb[0], bb[1], bb[2], bb[3]], params.pw, params.ph);
    const key = `${Math.round(rect.x * 200)}:${Math.round(rect.y * 200)}:${Math.round(rect.width * 100)}:${Math.round(rect.height * 100)}`;
    if (seen.has(key)) continue;
    const cand = buildBoxCandidate(rect, bb[2] - bb[0], bb[3] - bb[1], params.pw, params.pageIdx, params.items, params.counter, hLines);
    if (cand) { seen.add(key); out.push(cand); }
  }
  out.push(...buildLineBandAreas(hLines, params.pageIdx, params.items, params.counter));
  return out;
}

function detectPrefillReasons(pageTexts: string[]): string[] {
  const joined = pageTexts.join("\n");
  const reasons: string[] = [];
  if (PREFILL_EMAIL_RE.test(joined) && !/@(?:exemple|example|diplomatie\.gouv|service-public|interieur\.gouv|campusfrance)\./i.test(joined)) reasons.push("email_detected");
  if (PREFILL_PASSPORT_RE.test(joined)) reasons.push("passport_number_detected");
  if (PREFILL_PHONE_RE.test(joined)) reasons.push("phone_detected");
  return reasons;
}

export async function extractPdfCandidates(bytes: Uint8Array, pageCount: number): Promise<PdfCandidatesResult> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, disableFontFace: true });
  const pdf = await task.promise;
  const pageTexts: string[] = [];
  const rawCandidates: PdfCandidateZone[] = [];
  const scannedPages: number[] = [];
  const clipOps = new Set<number>([pdfjs.OPS.clip, pdfjs.OPS.eoClip]);
  const counter = { n: 0 };

  for (let p = 1; p <= Math.min(pageCount, MAX_PDF_TEMPLATE_PAGES); p += 1) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const rawItems: ExtractedPdfTextItem[] = content.items
      .filter((raw): raw is typeof raw & { str: string; transform: number[]; width: number; height: number } => "str" in raw && Boolean(raw.str.trim()))
      .map((raw) => {
        const h = Math.max(0.008, (raw.height || Math.abs(raw.transform[3]) || 8) / vp.height);
        return { str: raw.str.trim(), x: clamp01(raw.transform[4] / vp.width), y: clamp01(1 - raw.transform[5] / vp.height - h), width: clamp01((raw.width || 6) / vp.width), height: h };
      });
    const items = mergeSameLineTextItems(rawItems);
    if (items.length < 5) scannedPages.push(p - 1);
    pageTexts.push(items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim().slice(0, 3500));
    rawCandidates.push(...parseGlyphCheckboxes(items, p - 1, counter));
    const ops = await page.getOperatorList();
    rawCandidates.push(...parseOpPathShapes({ ops, constructPathOp: pdfjs.OPS.constructPath, clipOps, pw: vp.width, ph: vp.height, pageIdx: p - 1, items, counter }));
  }
  await task.destroy();
  const candidates = deduplicateOverlappingAreas(rawCandidates);
  const prefillReasons = detectPrefillReasons(pageTexts);
  return { pageTexts, candidates, scannedPages, looksPrefilled: prefillReasons.length > 0, prefillReasons };
}
