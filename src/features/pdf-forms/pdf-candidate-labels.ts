import "server-only";
import type { PdfCandidateZone } from "./types";

export interface ExtractedPdfTextItem { str: string; x: number; y: number; width: number; height: number; }

export const CHECKBOX_GLYPH_RE = /^[\u2610\u25A1\u25A2\u25FB\u25FC\uF063\uF06F\uF0A8\uF0FE]$/;
const RESERVED_LABEL_RE = /(reserve\s*a\s*l['’]?administration|cadre\s*reserve|usage\s*officiel|official\s*use\s*only|ne\s*rien\s*inscrire|partie\s*reservee|cachet\s*du\s*poste|emplacement\s*du\s*talon|date\s*d['’]?introduction|numero\s*de\s*la\s*demande|agent\(s\)\s*traitant|remarques|\baccord\b|\brefus\b|decision\s*du\s*poste|photographie|photo\s*d['’]?identite|coller\s*une\s*photo|espace\s*photo)/i;
const YES_NO_ONLY_RE = /^(oui|non|yes|no)\s*[:.]?$/i;
const QUESTION_START_RE = /^\d{1,2}\.\s+/;

export function isReservedLabel(label: string): boolean {
  const n = label.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return RESERVED_LABEL_RE.test(n);
}

/**
 * B8: Checks if a zone lies in the French visa form's reserved right-hand admin column or top photo box.
 */
export function isReservedGeometry(page: number, x: number, y: number, width: number, label: string): boolean {
  if (isReservedLabel(label)) return true;
  if (page === 0 && x >= 0.718) return true; // Top-right photo box & right admin/decision column
  return false;
}

export function mergeSameLineTextItems(rawItems: ExtractedPdfTextItem[]): ExtractedPdfTextItem[] {
  const sorted = [...rawItems].sort((a, b) => (Math.abs(a.y - b.y) < 0.005 ? a.x - b.x : a.y - b.y));
  const out: ExtractedPdfTextItem[] = [];
  for (const it of sorted) {
    if (CHECKBOX_GLYPH_RE.test(it.str)) { out.push(it); continue; }
    const prev = out[out.length - 1];
    const sameLine = prev && !CHECKBOX_GLYPH_RE.test(prev.str) && Math.abs((prev.y + prev.height / 2) - (it.y + it.height / 2)) <= 0.005;
    const gap = sameLine ? it.x - (prev.x + prev.width) : Infinity;
    if (sameLine && gap >= -0.004 && gap <= 0.015) {
      prev.str = `${prev.str}${gap <= 0.0018 ? "" : " "}${it.str}`.replace(/\s+/g, " ").trim();
      prev.width = Math.max(prev.width, it.x + it.width - prev.x);
      prev.height = Math.max(prev.height, it.height);
    } else {
      out.push({ ...it });
    }
  }
  return out;
}

function findNearestQuestionContext(items: ExtractedPdfTextItem[], rx: number, ry: number): string {
  let best = "";
  let bestDist = Infinity;
  for (const it of items) {
    if (it.y > ry + 0.012 || ry - it.y > 0.08) continue;
    if (!QUESTION_START_RE.test(it.str) && !it.str.includes("?") && it.str.length < 18) continue;
    if (it.x > rx + 0.05) continue;
    const dist = Math.abs(ry - it.y) * 4 + (rx - it.x) * 0.1;
    if (dist < bestDist) { bestDist = dist; best = it.str; }
  }
  return best.slice(0, 100);
}

// B8: Strongly prefer labels strictly on the SAME line immediately to the RIGHT of the checkbox
// (prevents "Activité professionnelle" from grabbing "Etablissement familial" on the row below).
function checkboxLabelScore(it: ExtractedPdfTextItem, rx: number, ry: number, rw: number, rh: number): number {
  const dy = Math.abs((it.y + it.height / 2) - (ry + rh / 2));
  if (dy > 0.0055) return Infinity;
  const dxRight = it.x - (rx + rw);
  if (dxRight >= -0.003 && dxRight < 0.16) return dxRight + dy * 10;
  const dxLeft = rx - (it.x + it.width);
  return dxLeft >= -0.003 && dxLeft < 0.12 ? dxLeft + 0.08 + dy * 10 : Infinity;
}

function areaLabelScore(it: ExtractedPdfTextItem, rx: number, ry: number, rw: number, rh: number): number {
  const above = ry - (it.y + it.height);
  const sameCol = it.x >= rx - 0.03 && it.x <= rx + rw + 0.03;
  if (above >= -0.004 && above < 0.035 && sameCol) return above + Math.abs(it.x - rx) * 0.2;
  const dy = Math.abs((it.y + it.height / 2) - (ry + rh / 2));
  const dxLeft = rx - (it.x + it.width);
  return dy < 0.02 && dxLeft >= -0.01 && dxLeft < 0.18 ? dxLeft + 0.03 : Infinity;
}

export function findNearbyLabel(items: ExtractedPdfTextItem[], rx: number, ry: number, rw: number, rh: number, kind: "area" | "checkbox"): string {
  let best = "";
  let bestScore = Infinity;
  for (const it of items) {
    if (!it.str || CHECKBOX_GLYPH_RE.test(it.str)) continue;
    const score = kind === "checkbox" ? checkboxLabelScore(it, rx, ry, rw, rh) : areaLabelScore(it, rx, ry, rw, rh);
    if (score < bestScore) { bestScore = score; best = it.str; }
  }
  const trimmed = best.trim();
  if (kind === "checkbox" && YES_NO_ONLY_RE.test(trimmed)) {
    const qCtx = findNearestQuestionContext(items, rx, ry);
    if (qCtx) return `${qCtx} — ${trimmed}`.slice(0, 140);
  }
  return trimmed.slice(0, 140);
}

/**
 * B8: Synthesize band areas between consecutive horizontal divider lines when a form draws
 * separated rows instead of closed rectangles (e.g. Cerfa Q22 between y=0.79 and y=0.88).
 */
export function buildLineBandAreas(lines: Array<{ x: number; y: number; width: number }>, pageIdx: number, items: ExtractedPdfTextItem[], counter: { n: number }): PdfCandidateZone[] {
  const wide = lines.filter((l) => l.width >= 0.35).sort((a, b) => a.y - b.y);
  const out: PdfCandidateZone[] = [];
  for (let i = 0; i < wide.length - 1; i += 1) {
    const top = wide[i];
    const bot = wide[i + 1];
    const gap = bot.y - top.y;
    if (gap < 0.032 || gap > 0.25) continue;
    const x = Math.max(top.x, bot.x);
    const width = Math.min(top.x + top.width, bot.x + bot.width) - x;
    if (width < 0.35) continue;
    const label = findNearbyLabel(items, x, top.y + 0.005, width, gap - 0.01, "area");
    counter.n += 1;
    out.push({ id: `p${pageIdx}-b${counter.n}`, page: pageIdx, kind: "area", x, y: top.y + 0.016, width, height: Math.max(0.018, gap - 0.02), nearbyLabel: label, reserved: isReservedGeometry(pageIdx, x, top.y, width, label) });
  }
  return out;
}

export function deduplicateOverlappingAreas(candidates: PdfCandidateZone[]): PdfCandidateZone[] {
  const cells = candidates.filter((c) => c.kind === "area" && c.height > 0.02);
  const kept = candidates.filter((c) => {
    if (c.kind !== "area" || c.height > 0.02) return true;
    return !cells.some((cell) => {
      if (cell.page !== c.page) return false;
      const ov = Math.min(cell.x + cell.width, c.x + c.width) - Math.max(cell.x, c.x);
      return ov / Math.min(cell.width, c.width) >= 0.5 && c.y >= cell.y - 0.008 && c.y <= cell.y + cell.height + 0.012;
    });
  });
  // B8: One area per place — remove near-identical duplicate areas (IoU >= 0.65).
  const finalOut: PdfCandidateZone[] = [];
  for (const c of kept) {
    if (c.kind !== "area") { finalOut.push(c); continue; }
    const dup = finalOut.some((prev) => {
      if (prev.kind !== "area" || prev.page !== c.page) return false;
      const ox = Math.max(0, Math.min(prev.x + prev.width, c.x + c.width) - Math.max(prev.x, c.x));
      const oy = Math.max(0, Math.min(prev.y + prev.height, c.y + c.height) - Math.max(prev.y, c.y));
      const inter = ox * oy;
      const union = prev.width * prev.height + c.width * c.height - inter;
      return union > 0 && inter / union >= 0.65;
    });
    if (!dup) finalOut.push(c);
  }
  return finalOut;
}
