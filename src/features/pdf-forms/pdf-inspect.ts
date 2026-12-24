import "server-only";
import crypto from "node:crypto";
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  type PDFField,
  type PDFPage,
} from "@cantoo/pdf-lib";
import { isStudentToCompleteField } from "./data-keys";
import { MAX_PDF_TEMPLATE_BYTES, MAX_PDF_TEMPLATE_PAGES } from "./schemas";
import type { PdfFieldInputType, PdfFormFieldBox } from "./types";

export type PdfInspectErrorKey = "fileTooLarge" | "tooManyPages" | "passwordProtected" | "xfaOnly" | "damagedPdf" | "notPdf";

export interface InspectedPdfResult {
  ok: true;
  fileHash: string;
  pageCount: number;
  formType: "fillable" | "flat";
  fields: PdfFormFieldBox[];
  pageTexts: string[];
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

function findWidgetPageAndRect(pages: PDFPage[], field: PDFField): { page: number; x: number; y: number; width: number; height: number } {
  try {
    const widget = field.acroField.getWidgets()[0];
    if (!widget) return { page: 0, x: 0.05, y: 0.05, width: 0.25, height: 0.03 };
    const rect = widget.getRectangle();
    const pageRef = widget.P();
    let pageIdx = 0;
    if (pageRef) {
      const found = pages.findIndex((p) => p.ref.toString() === pageRef.toString());
      if (found >= 0) pageIdx = found;
    }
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

function extractFillableBoxes(doc: PDFDocument): PdfFormFieldBox[] {
  const form = doc.getForm();
  const pages = doc.getPages();
  const out: PdfFormFieldBox[] = [];
  for (const field of form.getFields()) {
    const fieldType = getFieldInputType(field);
    if (!fieldType) continue;
    const fieldName = field.getName();
    const rect = findWidgetPageAndRect(pages, field);
    const maxLen = field instanceof PDFTextField ? (field.getMaxLength() ?? null) : null;
    const label = fieldName.replace(/[_\-.]+/g, " ").trim() || fieldName;
    out.push({
      id: `f-${out.length + 1}`,
      fieldName,
      label,
      fieldType,
      ...rect,
      dataKey: null,
      maxLength: maxLen,
      options: getFieldOptions(field),
      studentToComplete: isStudentToCompleteField(fieldName, label, null),
    });
  }
  return out;
}

function hasXfaPayload(doc: PDFDocument): boolean {
  try {
    const form = doc.getForm();
    return form.acroForm.dict.has(PDFName.of("XFA"));
  } catch {
    return false;
  }
}

async function extractUntrustedPageTexts(bytes: Uint8Array, pageCount: number): Promise<string[]> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, disableFontFace: true });
    const pdf = await task.promise;
    const texts: string[] = [];
    for (let p = 1; p <= Math.min(pageCount, MAX_PDF_TEMPLATE_PAGES); p += 1) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const joined = content.items
        .map((it) => ("str" in it ? it.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 2500);
      texts.push(joined);
    }
    await task.destroy();
    return texts;
  } catch {
    return [];
  }
}

export async function inspectUploadedPdf(bytes: Uint8Array): Promise<InspectedPdfResult | InspectedPdfFailure> {
  if (bytes.byteLength === 0) return { ok: false, errorKey: "notPdf", message: "Empty file" };
  if (bytes.byteLength > MAX_PDF_TEMPLATE_BYTES) {
    return { ok: false, errorKey: "fileTooLarge", message: "PDF exceeds 10 MB limit" };
  }
  const header = Buffer.from(bytes.subarray(0, 8)).toString("latin1");
  if (!header.includes("%PDF-")) {
    return { ok: false, errorKey: "notPdf", message: "File is not a valid PDF" };
  }
  const fileHash = crypto.createHash("sha256").update(bytes).digest("hex");

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/encrypt|password/i.test(msg)) {
      return { ok: false, errorKey: "passwordProtected", message: "Password-protected PDFs cannot be filled" };
    }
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
  const pageTexts = fields.length === 0 ? await extractUntrustedPageTexts(bytes, pageCount) : [];
  return {
    ok: true,
    fileHash,
    pageCount,
    formType: fields.length > 0 ? "fillable" : "flat",
    fields,
    pageTexts,
  };
}
