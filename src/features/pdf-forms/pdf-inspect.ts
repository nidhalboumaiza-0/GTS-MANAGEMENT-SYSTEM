import "server-only";
import crypto from "node:crypto";
import {
  PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField,
  type PDFField, type PDFPage,
} from "@cantoo/pdf-lib";
import { isStudentToCompleteField } from "./data-keys";
import { extractPdfCandidates } from "./pdf-candidates";
import { MAX_PDF_TEMPLATE_BYTES, MAX_PDF_TEMPLATE_PAGES } from "./schemas";
import type { PdfCandidateZone, PdfFieldInputType, PdfFormFieldBox } from "./types";

export type PdfInspectErrorKey = "fileTooLarge" | "tooManyPages" | "passwordProtected" | "xfaOnly" | "damagedPdf" | "notPdf";

export interface InspectedPdfResult {
  ok: true;
  fileHash: string;
  pageCount: number;
  formType: "fillable" | "flat";
  fields: PdfFormFieldBox[];
  pageTexts: string[];
  candidates: PdfCandidateZone[];
  scannedPages: number[];
  looksPrefilled: boolean;
  prefillReasons: string[];
}

export interface InspectedPdfFailure {
  ok: false;
  errorKey: PdfInspectErrorKey;
  message: string;
}

function getFieldInputType(field: PDFField): PdfFieldInputType | null {
  if (field instanceof PDFTextField) return "text";
  if (field instanceof PDFCheckBox) return "checkbox";
  if (field instanceof PDFRadioGroup) return "radio";
  if (field instanceof PDFDropdown) return "dropdown";
  if (field instanceof PDFOptionList) return "option_list";
  return null;
}

function getFieldOptions(field: PDFField): string[] | undefined {
  if (field instanceof PDFRadioGroup || field instanceof PDFDropdown || field instanceof PDFOptionList) {
    return field.getOptions();
  }
  return undefined;
}

function findWidgetPageAndRect(pages: PDFPage[], field: PDFField) {
  try {
    const widget = field.acroField.getWidgets()[0];
    if (!widget) return { page: 0, x: 0.05, y: 0.05, width: 0.25, height: 0.03 };
    const rect = widget.getRectangle();
    const pageRef = widget.P();
    const found = pageRef ? pages.findIndex((p) => p.ref.toString() === pageRef.toString()) : 0;
    const pageIdx = found >= 0 ? found : 0;
    const { width: pw, height: ph } = pages[pageIdx].getSize();
    return {
      page: pageIdx,
      x: Math.max(0, Math.min(0.99, rect.x / pw)),
      y: Math.max(0, Math.min(0.99, 1 - (rect.y + rect.height) / ph)),
      width: Math.max(0.01, Math.min(1, rect.width / pw)),
      height: Math.max(0.01, Math.min(0.25, rect.height / ph)),
    };
  } catch {
    return { page: 0, x: 0.05, y: 0.05, width: 0.25, height: 0.03 };
  }
}

function detectFillablePrefill(doc: PDFDocument): string[] {
  const reasons: string[] = [];
  for (const field of doc.getForm().getFields()) {
    if (field instanceof PDFTextField && (field.getText() ?? "").trim().length > 0) {
      reasons.push("fillable_text_present");
      break;
    }
    if (field instanceof PDFCheckBox && field.isChecked()) {
      reasons.push("fillable_checkbox_checked");
      break;
    }
  }
  return reasons;
}

function extractFillableBoxes(doc: PDFDocument): PdfFormFieldBox[] {
  const pages = doc.getPages();
  const out: PdfFormFieldBox[] = [];
  for (const field of doc.getForm().getFields()) {
    const fieldType = getFieldInputType(field);
    if (!fieldType) continue;
    const fieldName = field.getName();
    const rect = findWidgetPageAndRect(pages, field);
    const maxLen = field instanceof PDFTextField ? (field.getMaxLength() ?? null) : null;
    const multiline = field instanceof PDFTextField ? field.isMultiline() : false;
    const label = fieldName.replace(/[_\-.]+/g, " ").trim() || fieldName;
    out.push({
      id: `f-${out.length + 1}`, fieldName, label, fieldType, ...rect,
      dataKey: null, maxLength: maxLen, multiline, options: getFieldOptions(field),
      studentToComplete: isStudentToCompleteField(fieldName, label, null),
    });
  }
  return out;
}

function hasXfaPayload(doc: PDFDocument): boolean {
  try {
    return doc.getForm().acroForm.dict.has(PDFName.of("XFA"));
  } catch {
    return false;
  }
}

export async function inspectUploadedPdf(bytes: Uint8Array): Promise<InspectedPdfResult | InspectedPdfFailure> {
  if (bytes.byteLength === 0) return { ok: false, errorKey: "notPdf", message: "Empty file" };
  if (bytes.byteLength > MAX_PDF_TEMPLATE_BYTES) {
    return { ok: false, errorKey: "fileTooLarge", message: "PDF exceeds 10 MB limit" };
  }
  if (!Buffer.from(bytes.subarray(0, 8)).toString("latin1").includes("%PDF-")) {
    return { ok: false, errorKey: "notPdf", message: "File is not a valid PDF" };
  }
  const fileHash = crypto.createHash("sha256").update(bytes).digest("hex");

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/encrypt|password/i.test(msg)) return { ok: false, errorKey: "passwordProtected", message: "Password-protected PDFs cannot be filled" };
    return { ok: false, errorKey: "damagedPdf", message: `Damaged PDF: ${msg.slice(0, 120)}` };
  }

  const pageCount = doc.getPageCount();
  if (pageCount > MAX_PDF_TEMPLATE_PAGES) {
    return { ok: false, errorKey: "tooManyPages", message: `PDF has ${pageCount} pages (max ${MAX_PDF_TEMPLATE_PAGES})` };
  }

  const fields = extractFillableBoxes(doc);
  if (fields.length === 0 && hasXfaPayload(doc)) {
    return { ok: false, errorKey: "xfaOnly", message: "XFA-only PDFs are not supported" };
  }
  if (fields.length > 0) {
    const prefillReasons = detectFillablePrefill(doc);
    return { ok: true, fileHash, pageCount, formType: "fillable", fields, pageTexts: [], candidates: [], scannedPages: [], looksPrefilled: prefillReasons.length > 0, prefillReasons };
  }
  try {
    const cand = await extractPdfCandidates(bytes, pageCount);
    return { ok: true, fileHash, pageCount, formType: "flat", fields: [], ...cand };
  } catch {
    return { ok: true, fileHash, pageCount, formType: "flat", fields: [], pageTexts: [], candidates: [], scannedPages: [], looksPrefilled: false, prefillReasons: [] };
  }
}
