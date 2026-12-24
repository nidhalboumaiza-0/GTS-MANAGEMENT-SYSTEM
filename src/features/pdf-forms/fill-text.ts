import "server-only";
import {
  PDFCheckBox, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField,
  type PDFDocument, type PDFFont, type PDFForm, type PDFPage,
} from "@cantoo/pdf-lib";
import { containsArabicText, drawBidiTextInBox, MIN_PDF_FONT_SIZE, wrapTextToLines } from "./bidi-draw";
import { doesSemanticChoiceMatch } from "./choice-codes";
import type { PdfFillWarning, PdfFormFieldBox } from "./types";

function normMatch(val: string): string {
  return val.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}

export function doesCheckboxValueMatch(raw: string, box: PdfFormFieldBox): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return false;
  if (box.matchValue && box.matchValue.trim()) {
    return doesSemanticChoiceMatch(cleaned, box.matchValue);
  }
  const mapped = box.optionMap?.[cleaned] ?? box.optionMap?.[cleaned.toLowerCase()];
  if (mapped === "checked") return true;
  if (mapped === "unchecked") return false;
  return ["true", "1", "yes", "oui", "x", "checked", normMatch(box.fieldName)].includes(normMatch(cleaned));
}

function resolveOptionValue(raw: string, box: PdfFormFieldBox): string | null {
  const mapped = box.optionMap?.[raw] ?? box.optionMap?.[raw.toLowerCase()];
  if (mapped) return mapped;
  const opts = box.options ?? [];
  if (opts.length === 0) return raw;
  const needle = normMatch(raw);
  return opts.find((o) => normMatch(o) === needle) ?? null;
}

function fitsMultiline(text: string, font: PDFFont, usableW: number, usableH: number): boolean {
  const lines = wrapTextToLines(text, { latin: font, arabic: font }, usableW, MIN_PDF_FONT_SIZE);
  const anyTooWide = lines.some((ln) => font.widthOfTextAtSize(ln, MIN_PDF_FONT_SIZE) > usableW + 0.5);
  return !anyTooWide && lines.length * (MIN_PDF_FONT_SIZE * 1.22) <= usableH + 1;
}

function checkTextFit(text: string, font: PDFFont, field: PDFTextField, multiline?: boolean): { fontSize: number; fits: boolean } {
  const rect = field.acroField.getWidgets()[0]?.getRectangle();
  const rw = rect?.width ?? 120;
  const rh = rect?.height ?? 16;
  const usableW = Math.max(8, rw - 4);
  let size = Math.min(11, Math.max(MIN_PDF_FONT_SIZE, rh * 0.62));
  while (size > MIN_PDF_FONT_SIZE && font.widthOfTextAtSize(text, size) > usableW) size = Math.max(MIN_PDF_FONT_SIZE, size - 0.5);
  if (!text.includes("\n") && font.widthOfTextAtSize(text, size) <= usableW + 0.5) return { fontSize: size, fits: true };
  if (!multiline && !field.isMultiline()) return { fontSize: size, fits: false };
  return { fontSize: MIN_PDF_FONT_SIZE, fits: fitsMultiline(text, font, usableW, Math.max(8, rh - 2)) };
}

function findWidgetPage(pages: PDFPage[], field: PDFTextField): PDFPage | null {
  const widget = field.acroField.getWidgets()[0];
  if (!widget) return null;
  const pageRef = widget.P();
  if (!pageRef) return pages[0] ?? null;
  return pages.find((p) => p.ref.toString() === pageRef.toString()) ?? pages[0] ?? null;
}

function detachArabicWidget(form: PDFForm, page: PDFPage, field: PDFTextField, widget: ReturnType<PDFTextField["acroField"]["getWidgets"]>[number]) {
  try {
    const annots = page.node.Annots();
    const refStr = widget.dict.context.getObjectRef(widget.dict)?.toString();
    if (annots && refStr) {
      for (let i = annots.size() - 1; i >= 0; i -= 1) {
        if (annots.get(i)?.toString() === refStr) annots.remove(i);
      }
    }
    form.removeField(field);
  } catch {
    field.setText("");
    field.enableReadOnly();
    if (field.acroField.dict.get(PDFName.of("AP"))) field.acroField.dict.delete(PDFName.of("AP"));
  }
}

function fillArabicAcroField(params: {
  doc: PDFDocument; form: PDFForm; pages: PDFPage[]; field: PDFTextField;
  box: PdfFormFieldBox; formatted: string; fonts: { latin: PDFFont; arabic: PDFFont }; warnings: PdfFillWarning[];
}): boolean {
  const { field, box, formatted, warnings } = params;
  const widget = field.acroField.getWidgets()[0];
  const page = findWidgetPage(params.pages, field);
  if (!widget || !page) { warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "field_missing" }); return false; }
  const rect = widget.getRectangle();
  const res = drawBidiTextInBox({
    page, text: formatted, fonts: params.fonts, x: rect.x, y: rect.y,
    width: rect.width, height: rect.height, preferredFontSize: box.fontSize,
    align: box.align, multiline: box.multiline || field.isMultiline(),
  });
  if (!res.drawn) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "does_not_fit", attemptedValue: formatted });
    return false;
  }
  detachArabicWidget(params.form, page, field, widget);
  return true;
}

export function fillAcroTextField(params: {
  doc: PDFDocument; form: PDFForm; pages: PDFPage[]; box: PdfFormFieldBox;
  formatted: string; fonts: { latin: PDFFont; arabic: PDFFont }; warnings: PdfFillWarning[];
}): boolean {
  const { form, box, formatted, fonts, warnings } = params;
  const field = form.getTextField(box.fieldName);
  if (field.isReadOnly()) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "read_only" });
    return false;
  }
  const maxLen = box.maxLength ?? field.getMaxLength() ?? null;
  if (maxLen && formatted.length > maxLen) {
    // A2: NEVER truncate a value; leave field blank and report warning.
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "exceeds_max_length", attemptedValue: formatted });
    return false;
  }
  // A6: Route Arabic text in fillable fields through bidi-draw so dates/numbers stay LTR.
  if (containsArabicText(formatted)) return fillArabicAcroField({ ...params, field });

  const fit = checkTextFit(formatted, fonts.latin, field, box.multiline);
  if (!fit.fits) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "does_not_fit", attemptedValue: formatted });
    return false;
  }
  if (box.multiline && !field.isMultiline()) field.enableMultiline();
  field.setText(formatted);
  field.setFontSize(fit.fontSize);
  field.updateAppearances(fonts.latin);
  return true;
}

export function fillAcroChoiceField(form: PDFForm, box: PdfFormFieldBox, raw: string, warnings: PdfFillWarning[]): boolean {
  const f = form.getField(box.fieldName);
  if (f instanceof PDFCheckBox) {
    if (doesCheckboxValueMatch(raw, box)) f.check();
    else f.uncheck();
    return true;
  }
  const matched = resolveOptionValue(raw, box);
  if (!matched) {
    warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "option_unmatched", attemptedValue: raw });
    return false;
  }
  if (f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) {
    f.select(matched);
    return true;
  }
  return false;
}
