import "server-only";
import fs from "node:fs";
import path from "node:path";
import bidiFactory from "bidi-js";
import type { PDFDocument, PDFFont, PDFPage } from "@cantoo/pdf-lib";
import { grayscale } from "@cantoo/pdf-lib";

const bidi = bidiFactory();
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const MIN_FONT_SIZE = 6;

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
    if (prev && prev.isArabic === isArabic && prev.isRtl === isRtl) {
      prev.indices.push(idx);
    } else {
      grouped.push({ isArabic, isRtl, indices: [idx] });
    }
  }
  return grouped.map((g) => ({
    isArabic: g.isArabic,
    isRtl: g.isRtl,
    // Keep logical index order inside each run (fontkit shapes Arabic RTL internally; LTR stays LTR).
    text: g.indices.slice().sort((a, b) => a - b).map((i) => chars[i]).join(""),
  }));
}

function measureRunsWidth(runs: BidiVisualRun[], fonts: { latin: PDFFont; arabic: PDFFont }, size: number): number {
  let width = 0;
  for (const run of runs) {
    const font = run.isArabic ? fonts.arabic : fonts.latin;
    width += font.widthOfTextAtSize(run.text, size);
  }
  return width;
}

export function fitRunsToWidth(
  runs: BidiVisualRun[],
  fonts: { latin: PDFFont; arabic: PDFFont },
  maxWidth: number,
  preferredSize: number,
): { size: number; totalWidth: number; overflowed: boolean } {
  let size = Math.max(MIN_FONT_SIZE, preferredSize);
  let totalWidth = measureRunsWidth(runs, fonts, size);
  while (size > MIN_FONT_SIZE && totalWidth > maxWidth) {
    size = Math.max(MIN_FONT_SIZE, size - 0.5);
    totalWidth = measureRunsWidth(runs, fonts, size);
  }
  return { size, totalWidth, overflowed: totalWidth > maxWidth + 0.5 };
}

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
}): { fontSize: number; overflowed: boolean } {
  const runs = buildBidiVisualRuns(params.text);
  if (runs.length === 0) return { fontSize: params.preferredFontSize ?? 10, overflowed: false };

  const baseSize = params.preferredFontSize ?? Math.min(11, Math.max(7, params.height * 0.62));
  const fit = fitRunsToWidth(runs, params.fonts, Math.max(4, params.width - 2), baseSize);

  const hasArabic = containsArabicText(params.text);
  let startX = params.x + 1;
  if (params.align === "center") startX = params.x + Math.max(0, (params.width - fit.totalWidth) / 2);
  else if (params.align === "end" || (hasArabic && !params.align)) {
    startX = params.x + Math.max(1, params.width - fit.totalWidth - 1);
  }
  const baselineY = params.y + Math.max(1, (params.height - fit.size * 0.85) / 2);

  let cursorX = startX;
  for (const run of runs) {
    const font = run.isArabic ? params.fonts.arabic : params.fonts.latin;
    // Notice: Arabic shaping via Cairo + fontkit needs logical order per run;
    // reversing characters for bidi-js RTL indices would break ligatures if reversed again.
    params.page.drawText(run.text, {
      x: cursorX,
      y: baselineY,
      size: fit.size,
      font,
      color: grayscale(0.08),
    });
    cursorX += font.widthOfTextAtSize(run.text, fit.size);
  }
  return { fontSize: fit.size, overflowed: fit.overflowed };
}
