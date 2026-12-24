import "server-only";
import type { PdfCandidateZone } from "./types";

export interface ExtractedPdfTextItem { str: string; x: number; y: number; width: number; height: number; }

export const CHECKBOX_GLYPH_RE = /^[\u2610\u25A1\u25A2\u25FB\u25FC\uF063\uF06F\uF0A8\uF0FE]$/;
const RESERVED_LABEL_RE = /(reserve\s*a\s*l['’]?administration|cadre\s*reserve|usage\s*officiel|official\s*use\s*only|ne\s*rien\s*inscrire|partie\s*reservee|cachet\s*du\s*poste|emplacement\s*du\s*talon|date\s*d['’]?introduction|numero\s*de\s*la\s*demande|agent\(s\)\s*traitant|remarques|\baccord\b|\brefus\b|photographie|photo\s*d['’]?identite|coller\s*une\s*photo|espace\s*photo)/i;
const YES_NO_ONLY_RE = /^(oui|non|yes|no)\s*[:.]?$/i;
const QUESTION_START_RE = /^\d{1,2}\.\s+/;

export function isReservedLabel(label: string): boolean {
  const n = label.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return RESERVED_LABEL_RE.test(n);
}

/**
 * C2: Join neighboring same-line text items (gap <= 0.015) so split PDF words like "E" + "tudes"
 * become "Etudes", "Etablissement familial", "Etablissement privé" instead of truncated letters.
 */
export function mergeSameLineTextItems(rawItems: ExtractedPdfTextItem[]): ExtractedPdfTextItem[] {
  const sorted = [...rawItems].sort((a, b) => (Math.abs(a.y - b.y) < 0.006 ? a.x - b.x : a.y - b.y));
  const out: ExtractedPdfTextItem[] = [];
  for (const it of sorted) {
    if (CHECKBOX_GLYPH_RE.test(it.str)) { out.push(it); continue; }
    const prev = out[out.length - 1];
    const sameLine = prev && !CHECKBOX_GLYPH_RE.test(prev.str) && Math.abs((prev.y + prev.height / 2) - (it.y + it.height / 2)) <= 0.006;
    const gap = sameLine ? it.x - (prev.x + prev.width) : Infinity;
    if (sameLine && gap >= -0.004 && gap <= 0.016) {
      const sep = gap <= 0.0018 ? "" : " ";
      prev.str = `${prev.str}${sep}${it.str}`.replace(/\s+/g, " ").trim();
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

function checkboxLabelScore(it: ExtractedPdfTextItem, rx: number, ry: number, rw: number, rh: number): number {
  if (Math.abs((it.y + it.height / 2) - (ry + rh / 2)) > 0.01) return Infinity;
  const dxRight = it.x - (rx + rw);
  if (dxRight >= -0.004 && dxRight < 0.16) return dxRight;
  const dxLeft = rx - (it.x + it.width);
  return dxLeft >= -0.004 && dxLeft < 0.14 ? dxLeft + 0.05 : Infinity;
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
 * C4: Deduplicate overlapping cell + bottom-line candidates on the same page.
 * When a thin horizontal line overlaps or sits along the bottom of a real cell box, keep the cell.
 */
export function deduplicateOverlappingAreas(candidates: PdfCandidateZone[]): PdfCandidateZone[] {
  const cells = candidates.filter((c) => c.kind === "area" && c.height > 0.02);
  return candidates.filter((c) => {
    if (c.kind !== "area" || c.height > 0.02) return true;
    const overlapsCell = cells.some((cell) => {
      if (cell.page !== c.page) return false;
      const horizOverlap = Math.min(cell.x + cell.width, c.x + c.width) - Math.max(cell.x, c.x);
      const minW = Math.min(cell.width, c.width);
      const insideVert = c.y >= cell.y - 0.008 && c.y <= cell.y + cell.height + 0.012;
      return minW > 0 && horizOverlap / minW >= 0.5 && insideVert;
    });
    return !overlapsCell;
  });
}
