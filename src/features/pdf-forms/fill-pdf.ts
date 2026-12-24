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

function buildMissingItem(box: PdfFormFieldBox): PdfFillMissingItem {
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
    options: box.options,
  };
}

function fillFlatBox(
  pages: PDFPage[],
  box: PdfFormFieldBox,
  raw: string,
  formatted: string,
  fonts: { latin: PDFFont; arabic: PDFFont },
  warnings: PdfFillWarning[],
): boolean {
  const page = pages[box.page];
  if (!page) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "field_missing" });
    return false;
  }
  const { width: pw, height: ph } = page.getSize();
  const isCheck = box.fieldType === "checkbox" || box.fieldType === "radio";
  if (isCheck) {
    if (!doesCheckboxValueMatch(raw, box)) return false;
    const res = drawBidiTextInBox({
      page, text: "X", fonts, x: box.x * pw, y: ph - box.y * ph - box.height * ph,
      width: box.width * pw, height: box.height * ph,
      preferredFontSize: box.fontSize ?? Math.max(7, Math.min(12, box.height * ph * 0.9)),
      align: "center",
    });
    return res.drawn;
  }
  const res = drawBidiTextInBox({
    page, text: formatted, fonts, x: box.x * pw, y: ph - box.y * ph - box.height * ph,
    width: box.width * pw, height: box.height * ph,
    preferredFontSize: box.fontSize, align: box.align, multiline: box.multiline,
  });
  if (!res.drawn) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "does_not_fit", attemptedValue: formatted });
    return false;
  }
  return true;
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
  templateBytes: Uint8Array;
  formType: "fillable" | "flat";
  mapping: PdfFormFieldBox[];
  context: PdfFillContext;
}): Promise<PdfFillOutcome> {
  const doc = await PDFDocument.load(params.templateBytes);
  doc.registerFontkit(fontkit);
  const fonts = await embedBundledPdfFonts(doc);
  const pages = doc.getPages();
  const form = params.formType === "fillable" ? doc.getForm() : null;
  const missingFields: PdfFillMissingItem[] = [];
  const studentToComplete: string[] = [];
  const warnings: PdfFillWarning[] = [];
  let filledCount = 0;
  let totalQuestions = 0;
  let answeredCount = 0;

  for (const box of params.mapping) {
    const r = applySingleBox({ doc, box, form, pages, fonts, context: params.context, missingFields, studentToComplete, warnings });
    if (r.filled) filledCount += 1;
    if (r.countedAsQuestion) totalQuestions += 1;
    if (r.answered) answeredCount += 1;
  }
  return { pdfBytes: await doc.save(), missingFields, studentToComplete, warnings, filledCount, totalQuestions, answeredCount };
}
