import "server-only";
import fs from "node:fs";
import path from "node:path";
import bidiFactory from "bidi-js";
import type { PDFDocument, PDFFont, PDFPage } from "@cantoo/pdf-lib";
import { grayscale } from "@cantoo/pdf-lib";

const bidi = bidiFactory();
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
export const MIN_PDF_FONT_SIZE = 6;

let latinFontBytes: Buffer | null = null;
let arabicFontBytes: Buffer | null = null;

function loadFontBytes(kind: "latin" | "arabic"): Buffer {
  const dir = path.resolve(process.cwd(), "src/assets/fonts");
  if (kind === "latin") {
    if (!latinFontBytes) latinFontBytes = fs.readFileSync(path.join(dir, "NotoSans-Regular.ttf"));
    return latinFontBytes;
  }
  if (!arabicFontBytes) arabicFontBytes = fs.readFileSync(path.join(dir, "Cairo-Regular.ttf"));
  return arabicFontBytes;
}

export async function embedBundledPdfFonts(doc: PDFDocument): Promise<{ latin: PDFFont; arabic: PDFFont }> {
  const [latin, arabic] = await Promise.all([
    doc.embedFont(loadFontBytes("latin"), { subset: false }),
    doc.embedFont(loadFontBytes("arabic"), { subset: false }),
  ]);
  return { latin, arabic };
}

export function containsArabicText(text: string): boolean {
  return ARABIC_CHAR_RE.test(text);
}

export interface BidiVisualRun {
  text: string;
  isArabic: boolean;
  isRtl: boolean;
}

/**
 * Splits text into visual left-to-right runs using bidi-js, keeping characters in LOGICAL order
 * inside each run so @pdf-lib/fontkit + Cairo shape Arabic RTL correctly while LTR dates/numbers
 * (e.g. 12/04/2005) stay strictly left-to-right and are never reversed.
 */
export function buildBidiVisualRuns(input: string): BidiVisualRun[] {
  const text = input.replace(/\r?\n/g, " ").trim();
  if (!text) return [];
  if (!containsArabicText(text)) return [{ text, isArabic: false, isRtl: false }];

  const embedding = bidi.getEmbeddingLevels(text, "rtl");
  const chars = Array.from(text);
  const reordered = bidi.getReorderedIndices(text, embedding);
  const orderedIndices = reordered.length === chars.length ? reordered : chars.map((_, i) => i);

  const grouped: Array<{ isArabic: boolean; isRtl: boolean; indices: number[] }> = [];
  for (const idx of orderedIndices) {
    const ch = chars[idx];
    const isRtl = ((embedding.levels[idx] ?? 0) & 1) === 1;
    const isArabic = ARABIC_CHAR_RE.test(ch) || (isRtl && ch === " ");
    const prev = grouped[grouped.length - 1];
    if (prev && prev.isArabic === isArabic && prev.isRtl === isRtl) prev.indices.push(idx);
    else grouped.push({ isArabic, isRtl, indices: [idx] });
  }
  return grouped.map((g) => ({
    isArabic: g.isArabic,
    isRtl: g.isRtl,
    text: g.indices.slice().sort((a, b) => a - b).map((i) => chars[i]).join(""),
  }));
}

export function measureRunsWidth(runs: BidiVisualRun[], fonts: { latin: PDFFont; arabic: PDFFont }, size: number): number {
  let width = 0;
  for (const run of runs) {
    width += (run.isArabic ? fonts.arabic : fonts.latin).widthOfTextAtSize(run.text, size);
  }
  return width;
}

export function wrapTextToLines(text: string, fonts: { latin: PDFFont; arabic: PDFFont }, maxWidth: number, size: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (measureRunsWidth(buildBidiVisualRuns(candidate), fonts, size) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function computeLineLayout(params: {
  text: string;
  fonts: { latin: PDFFont; arabic: PDFFont };
  usableW: number;
  usableH: number;
  preferredSize: number;
  multiline?: boolean;
}): { size: number; lines: string[]; lineHeight: number; fits: boolean } {
  const singleRuns = buildBidiVisualRuns(params.text);
  let size = Math.max(MIN_PDF_FONT_SIZE, params.preferredSize);
  let singleW = measureRunsWidth(singleRuns, params.fonts, size);
  while (size > MIN_PDF_FONT_SIZE && singleW > params.usableW) {
    size = Math.max(MIN_PDF_FONT_SIZE, size - 0.5);
    singleW = measureRunsWidth(singleRuns, params.fonts, size);
  }
  if (!params.text.includes("\n") && singleW <= params.usableW + 0.5) {
    return { size, lines: [params.text.trim()], lineHeight: size * 1.2, fits: true };
  }
  if (!params.multiline) {
    return { size, lines: [params.text.trim()], lineHeight: size * 1.2, fits: false };
  }
  const wrapped = wrapTextToLines(params.text, params.fonts, params.usableW, MIN_PDF_FONT_SIZE);
  const lineHeight = MIN_PDF_FONT_SIZE * 1.22;
  const anyTooWide = wrapped.some((ln) => measureRunsWidth(buildBidiVisualRuns(ln), params.fonts, MIN_PDF_FONT_SIZE) > params.usableW + 0.5);
  return { size: MIN_PDF_FONT_SIZE, lines: wrapped, lineHeight, fits: !anyTooWide && wrapped.length * lineHeight <= params.usableH + 1 };
}

function drawSingleLineRuns(params: {
  page: PDFPage; line: string; fonts: { latin: PDFFont; arabic: PDFFont };
  boxX: number; boxW: number; baselineY: number; size: number; align?: "start" | "center" | "end"; hasArabic: boolean;
}) {
  const runs = buildBidiVisualRuns(params.line);
  const totalW = measureRunsWidth(runs, params.fonts, params.size);
  let cursorX = params.boxX + 1.5;
  if (params.align === "center") cursorX = params.boxX + Math.max(0, (params.boxW - totalW) / 2);
  else if (params.align === "end" || (params.hasArabic && !params.align)) {
    cursorX = params.boxX + Math.max(1.5, params.boxW - totalW - 1.5);
  }
  for (const run of runs) {
    const font = run.isArabic ? params.fonts.arabic : params.fonts.latin;
    params.page.drawText(run.text, { x: cursorX, y: params.baselineY, size: params.size, font, color: grayscale(0.08) });
    cursorX += font.widthOfTextAtSize(run.text, params.size);
  }
}

/**
 * Draws text (Latin + French accents + Arabic RTL + LTR dates/numbers) inside a box.
 * Never truncates or clips: if it does not fit even shrunk to 6 pt (and wrapped when multiline),
 * draws nothing and returns `{ overflowed: true, drawn: false }`.
 */
export function drawBidiTextInBox(params: {
  page: PDFPage;
  text: string;
  fonts: { latin: PDFFont; arabic: PDFFont };
  x: number;
  y: number;
  width: number;
  height: number;
  preferredFontSize?: number;
  align?: "start" | "center" | "end";
  multiline?: boolean;
}): { fontSize: number; overflowed: boolean; drawn: boolean } {
  const cleaned = params.text.trim();
  if (!cleaned) return { fontSize: params.preferredFontSize ?? 10, overflowed: false, drawn: false };
  const baseSize = params.preferredFontSize ?? (params.multiline ? 9 : Math.min(9, Math.max(MIN_PDF_FONT_SIZE, params.height * 0.62)));
  const layout = computeLineLayout({
    text: cleaned, fonts: params.fonts, usableW: Math.max(4, params.width - 3),
    usableH: Math.max(6, params.height - 2), preferredSize: baseSize, multiline: params.multiline,
  });
  if (!layout.fits) return { fontSize: layout.size, overflowed: true, drawn: false };

  const hasArabic = containsArabicText(cleaned);
  // B7: Wrapped/multi-line text starts at the TOP of its box instead of floating in the middle.
  const blockH = layout.lines.length * layout.lineHeight;
  let baselineY = params.multiline && layout.lines.length > 1
    ? params.y + params.height - layout.size - 1.5
    : params.y + Math.max(1.5, (params.height + blockH) / 2 - layout.size * 0.92);
  for (const line of layout.lines) {
    drawSingleLineRuns({ page: params.page, line, fonts: params.fonts, boxX: params.x, boxW: params.width, baselineY, size: layout.size, align: params.align, hasArabic });
    baselineY -= layout.lineHeight;
  }
  return { fontSize: layout.size, overflowed: false, drawn: true };
}
