import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFForm, type PDFPage } from "@cantoo/pdf-lib";
import { drawBidiTextInBox, embedBundledPdfFonts } from "./bidi-draw";
import {
  formatMappedPdfValue,
  IDENTITY_SAVEABLE_KEYS,
  isStudentToCompleteField,
  PDF_DATE_KEYS,
  resolvePdfDataValue,
} from "./data-keys";
import { doesCheckboxValueMatch, fillAcroChoiceField, fillAcroTextField } from "./fill-text";
import type { PdfFillContext, PdfFillMissingItem, PdfFillOutcome, PdfFillWarning, PdfFormFieldBox } from "./types";

function extractQuestionNumber(label: string): string | null {
  const m = /^(?:Q\s*)?(\d{1,2})\s*[.):\-]/i.exec(label.trim());
  return m ? `Q${m[1]}` : null;
}

function getInputKind(box: PdfFormFieldBox): "text" | "date" | "choice" {
  if (box.dataKey && PDF_DATE_KEYS.has(box.dataKey)) return "date";
  if (box.fieldType === "checkbox" || box.fieldType === "radio" || box.fieldType === "dropdown" || box.fieldType === "option_list") {
    return "choice";
  }
  return "text";
}

function buildMissingItem(box: PdfFormFieldBox, optionsOverride?: string[]): PdfFillMissingItem {
  const key = box.dataKey ?? `unmapped:${box.id}`;
  return {
    dataKey: key,
    label: box.label || box.fieldName,
    fieldName: box.fieldName,
    boxId: box.id,
    page: box.page,
    hasDbField: Boolean(box.dataKey && IDENTITY_SAVEABLE_KEYS.has(box.dataKey)),
    saveableKey: box.dataKey && IDENTITY_SAVEABLE_KEYS.has(box.dataKey) ? box.dataKey : null,
    inputType: getInputKind(box),
    questionNumber: box.questionNumber ?? extractQuestionNumber(box.label),
    options: optionsOverride ?? box.options,
  };
}

function fillFlatBox(
  pages: PDFPage[], box: PdfFormFieldBox, raw: string, formatted: string,
  fonts: { latin: PDFFont; arabic: PDFFont }, warnings: PdfFillWarning[],
): boolean {
  const page = pages[box.page];
  if (!page) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "field_missing" });
    return false;
  }
  const { width: pw, height: ph } = page.getSize();
  const boxH = box.height * ph;
  const isCheck = box.fieldType === "checkbox" || box.fieldType === "radio";
  if (isCheck) {
    if (!doesCheckboxValueMatch(raw, box)) return false;
    return drawBidiTextInBox({
      page, text: "X", fonts, x: box.x * pw, y: ph - box.y * ph - boxH,
      width: box.width * pw, height: boxH,
      preferredFontSize: box.fontSize ?? Math.max(7, Math.min(12, boxH * 0.9)),
      align: "center",
    }).drawn;
  }
  // C7: Auto-wrap multi-word values inside cells >= 18pt tall (e.g. Q16 "Ministère de l'Intérieur").
  const res = drawBidiTextInBox({
    page, text: formatted, fonts, x: box.x * pw, y: ph - box.y * ph - boxH,
    width: box.width * pw, height: boxH,
    preferredFontSize: box.fontSize, align: box.align, multiline: box.multiline ?? boxH >= 18,
  });
  if (!res.drawn) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "does_not_fit", attemptedValue: formatted });
    return false;
  }
  return true;
}

function isGroupedFlatCheckbox(box: PdfFormFieldBox, form: PDFForm | null): boolean {
  return !form && (box.fieldType === "checkbox" || box.fieldType === "radio") && Boolean(box.dataKey);
}

function groupKeyForCheckbox(box: PdfFormFieldBox): string {
  const q = box.questionNumber ?? extractQuestionNumber(box.label) ?? `p${box.page}`;
  return `${q}::${box.dataKey}`;
}

function applyCheckboxGroup(params: {
  boxes: PdfFormFieldBox[]; pages: PDFPage[]; fonts: { latin: PDFFont; arabic: PDFFont };
  context: PdfFillContext; missingFields: PdfFillMissingItem[]; warnings: PdfFillWarning[];
}): { filled: number; answered: boolean } {
  const first = params.boxes[0];
  const raw = resolvePdfDataValue(params.context, first.dataKey!);
  const options = Array.from(new Set(params.boxes.map((b) => b.matchValue || b.label || b.fieldName).filter(Boolean)));
  if (!raw) {
    params.missingFields.push(buildMissingItem(first, options));
    return { filled: 0, answered: false };
  }
  let filled = 0;
  for (const box of params.boxes) {
    if (fillFlatBox(params.pages, box, raw, raw, params.fonts, params.warnings)) filled += 1;
  }
  if (filled === 0) {
    // C5: Never count an unticked checkbox group as answered; warn and ask staff to choose.
    params.warnings.push({ fieldName: first.fieldName, boxId: first.id, label: first.label, reason: "option_unmatched", attemptedValue: raw });
    params.missingFields.push(buildMissingItem(first, options));
    return { filled: 0, answered: false };
  }
  return { filled, answered: true };
}

function applySingleBox(params: {
  doc: PDFDocument; box: PdfFormFieldBox; form: PDFForm | null; pages: PDFPage[];
  fonts: { latin: PDFFont; arabic: PDFFont }; context: PdfFillContext;
  missingFields: PdfFillMissingItem[]; studentToComplete: string[]; warnings: PdfFillWarning[];
}): { filled: boolean; countedAsQuestion: boolean; answered: boolean } {
  const { box } = params;
  if (box.studentToComplete || isStudentToCompleteField(box.fieldName, box.label, box.dataKey)) {
    params.studentToComplete.push(box.label || box.fieldName);
    return { filled: false, countedAsQuestion: false, answered: false };
  }
  if (!box.dataKey) return { filled: false, countedAsQuestion: false, answered: false };
  const raw = resolvePdfDataValue(params.context, box.dataKey);
  if (!raw) {
    params.missingFields.push(buildMissingItem(box));
    return { filled: false, countedAsQuestion: true, answered: false };
  }
  const formatted = formatMappedPdfValue(raw, box);
  if (!params.form) {
    const filled = fillFlatBox(params.pages, box, raw, formatted, params.fonts, params.warnings);
    const hasWarn = params.warnings.some((w) => w.boxId === box.id);
    return { filled, countedAsQuestion: true, answered: !hasWarn };
  }
  try {
    const filled = box.fieldType === "text"
      ? fillAcroTextField({ doc: params.doc, form: params.form, pages: params.pages, box, formatted, fonts: params.fonts, warnings: params.warnings })
      : fillAcroChoiceField(params.form, box, raw, params.warnings);
    return { filled, countedAsQuestion: true, answered: filled };
  } catch {
    params.warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "field_missing" });
    return { filled: false, countedAsQuestion: true, answered: false };
  }
}

export async function fillPdfTemplateBytes(params: {
  templateBytes: Uint8Array; formType: "fillable" | "flat";
  mapping: PdfFormFieldBox[]; context: PdfFillContext;
}): Promise<PdfFillOutcome> {
  const doc = await PDFDocument.load(params.templateBytes);
  doc.registerFontkit(fontkit);
  const fonts = await embedBundledPdfFonts(doc);
  const pages = doc.getPages();
  const form = params.formType === "fillable" ? doc.getForm() : null;
  const missingFields: PdfFillMissingItem[] = [];
  const studentToComplete: string[] = [];
  const warnings: PdfFillWarning[] = [];
  const cbGroups = new Map<string, PdfFormFieldBox[]>();
  let filledCount = 0; let totalQuestions = 0; let answeredCount = 0;

  for (const box of params.mapping) {
    if (!box.studentToComplete && !isStudentToCompleteField(box.fieldName, box.label, box.dataKey) && isGroupedFlatCheckbox(box, form)) {
      const gKey = groupKeyForCheckbox(box);
      const list = cbGroups.get(gKey) ?? [];
      list.push(box);
      cbGroups.set(gKey, list);
      continue;
    }
    const r = applySingleBox({ doc, box, form, pages, fonts, context: params.context, missingFields, studentToComplete, warnings });
    if (r.filled) filledCount += 1;
    if (r.countedAsQuestion) totalQuestions += 1;
    if (r.answered) answeredCount += 1;
  }

  for (const groupBoxes of cbGroups.values()) {
    const gr = applyCheckboxGroup({ boxes: groupBoxes, pages, fonts, context: params.context, missingFields, warnings });
    filledCount += gr.filled;
    totalQuestions += 1;
    if (gr.answered) answeredCount += 1;
  }
  return { pdfBytes: await doc.save(), missingFields, studentToComplete, warnings, filledCount, totalQuestions, answeredCount };
}
