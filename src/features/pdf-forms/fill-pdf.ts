import "server-only";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField,
  type PDFFont, type PDFForm, type PDFPage,
} from "@cantoo/pdf-lib";
import { containsArabicText, drawBidiTextInBox, embedBundledPdfFonts } from "./bidi-draw";
import { formatMappedPdfValue, isStudentToCompleteField, resolvePdfDataValue } from "./data-keys";
import type { PdfFillContext, PdfFillMissingItem, PdfFillOutcome, PdfFillWarning, PdfFormFieldBox } from "./types";

const MIN_TEXT_FIELD_FONT = 6;

function resolveOptionValue(raw: string, box: PdfFormFieldBox): string | null {
  const mapped = box.optionMap?.[raw] ?? box.optionMap?.[raw.toLowerCase()];
  if (mapped) return mapped;
  const opts = box.options ?? [];
  if (opts.length === 0) return raw;
  const needle = raw.trim().toLowerCase();
  return opts.find((o) => o.trim().toLowerCase() === needle) ?? null;
}

function measureTextWidth(font: PDFFont, text: string, size: number) {
  return font.widthOfTextAtSize(text, size);
}

function fitTextFieldFont(text: string, font: PDFFont, field: PDFTextField): { fontSize: number; overflowed: boolean } {
  const rect = field.acroField.getWidgets()[0]?.getRectangle();
  let size = Math.min(11, Math.max(MIN_TEXT_FIELD_FONT, (rect?.height ?? 16) * 0.62));
  const usable = Math.max(8, (rect?.width ?? 120) - 4);
  let w = measureTextWidth(font, text, size);
  while (size > MIN_TEXT_FIELD_FONT && w > usable) {
    size = Math.max(MIN_TEXT_FIELD_FONT, size - 0.5);
    w = measureTextWidth(font, text, size);
  }
  return { fontSize: size, overflowed: w > usable + 0.5 };
}

function fillAcroTextField(form: PDFForm, box: PdfFormFieldBox, formatted: string, fonts: { latin: PDFFont; arabic: PDFFont }, warnings: PdfFillWarning[]): boolean {
  const field = form.getTextField(box.fieldName);
  if (field.isReadOnly()) { warnings.push({ fieldName: box.fieldName, reason: "read_only" }); return false; }
  const maxLen = box.maxLength ?? field.getMaxLength() ?? null;
  const valueToWrite = maxLen && formatted.length > maxLen ? (warnings.push({ fieldName: box.fieldName, reason: "overflow" }), formatted.slice(0, maxLen)) : formatted;
  const chosenFont = containsArabicText(formatted) ? fonts.arabic : fonts.latin;
  field.setText(valueToWrite);
  const fit = fitTextFieldFont(valueToWrite, chosenFont, field);
  field.setFontSize(fit.fontSize);
  field.updateAppearances(chosenFont);
  if (fit.overflowed) warnings.push({ fieldName: box.fieldName, reason: "overflow" });
  return true;
}

function fillAcroChoiceField(form: PDFForm, box: PdfFormFieldBox, raw: string, warnings: PdfFillWarning[]): boolean {
  const f = form.getField(box.fieldName);
  if (f instanceof PDFCheckBox) {
    const truthy = ["true", "1", "yes", "oui", "x", "checked", box.fieldName.toLowerCase()].includes(raw.toLowerCase());
    if (box.optionMap?.[raw] === "checked" || truthy) f.check(); else f.uncheck();
    return true;
  }
  const matched = resolveOptionValue(raw, box);
  if (!matched) { warnings.push({ fieldName: box.fieldName, reason: "option_unmatched" }); return false; }
  if (f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) { f.select(matched); return true; }
  return false;
}

function fillFlatBox(pages: PDFPage[], box: PdfFormFieldBox, formatted: string, fonts: { latin: PDFFont; arabic: PDFFont }, warnings: PdfFillWarning[]): boolean {
  const page = pages[box.page];
  if (!page) { warnings.push({ fieldName: box.fieldName, reason: "field_missing" }); return false; }
  const { width: pw, height: ph } = page.getSize();
  const drawText = box.fieldType === "checkbox" ? (["true", "1", "yes", "oui", "x"].includes(formatted.toLowerCase()) ? "X" : "") : formatted;
  if (!drawText) return false;
  const res = drawBidiTextInBox({ page, text: drawText, fonts, x: box.x * pw, y: ph - box.y * ph - box.height * ph, width: box.width * pw, height: box.height * ph, preferredFontSize: box.fontSize, align: box.align });
  if (res.overflowed) warnings.push({ fieldName: box.fieldName, reason: "overflow" });
  return true;
}

function applySingleBox(params: {
  box: PdfFormFieldBox;
  form: PDFForm | null;
  pages: PDFPage[];
  fonts: { latin: PDFFont; arabic: PDFFont };
  context: PdfFillContext;
  missingFields: PdfFillMissingItem[];
  studentToComplete: string[];
  warnings: PdfFillWarning[];
}): boolean {
  const { box } = params;
  if (box.studentToComplete || isStudentToCompleteField(box.fieldName, box.label, box.dataKey)) {
    params.studentToComplete.push(box.label || box.fieldName);
    return false;
  }
  if (!box.dataKey) return false;
  const raw = resolvePdfDataValue(params.context, box.dataKey);
  if (!raw) { params.missingFields.push({ dataKey: box.dataKey, label: box.label || box.fieldName, fieldName: box.fieldName }); return false; }
  const formatted = formatMappedPdfValue(raw, box);
  if (!params.form) return fillFlatBox(params.pages, box, formatted, params.fonts, params.warnings);
  try {
    return box.fieldType === "text"
      ? fillAcroTextField(params.form, box, formatted, params.fonts, params.warnings)
      : fillAcroChoiceField(params.form, box, raw, params.warnings);
  } catch {
    params.warnings.push({ fieldName: box.fieldName, reason: "field_missing" });
    return false;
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

  for (const box of params.mapping) {
    if (applySingleBox({ box, form, pages, fonts, context: params.context, missingFields, studentToComplete, warnings })) filledCount += 1;
  }
  return { pdfBytes: await doc.save(), missingFields, studentToComplete, warnings, filledCount };
}
