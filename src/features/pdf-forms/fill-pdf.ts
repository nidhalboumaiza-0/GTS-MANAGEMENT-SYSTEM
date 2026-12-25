import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFForm, type PDFPage } from "@cantoo/pdf-lib";
import { containsArabicText, drawBidiTextInBox, embedBundledPdfFonts } from "./bidi-draw";
import { doesSemanticChoiceMatch } from "./choice-codes";
import {
  formatMappedPdfValue,
  IDENTITY_SAVEABLE_KEYS,
  isStudentToCompleteField,
  normalizePdfDateInput,
  PDF_DATE_KEYS,
  resolvePdfDataValue,
} from "./data-keys";
import { doesCheckboxValueMatch, fillAcroChoiceField, fillAcroTextField } from "./fill-text";
import { CERFA_HAND_ONLY_ITEMS } from "./presets/cerfa-14571-06";
import type { PdfFillContext, PdfFillMissingItem, PdfFillOutcome, PdfFillWarning, PdfFormFieldBox } from "./types";

function extractQuestionNumber(label: string): string | null {
  const m = /^(?:Q\s*)?(\d{1,2})\s*[.):\-]/i.exec(label.trim());
  return m ? `Q${m[1]}` : null;
}

function getInputKind(box: PdfFormFieldBox): "text" | "date" | "choice" {
  if (box.dataKey && PDF_DATE_KEYS.has(box.dataKey)) return "date";
  if (box.fieldType === "checkbox" || box.fieldType === "radio" || box.fieldType === "dropdown" || box.fieldType === "option_list") return "choice";
  return "text";
}

function resolveMissingLabel(box: PdfFormFieldBox, isGroup: boolean): string {
  if (box.questionLabel?.trim()) return box.questionLabel.trim();
  const qNum = box.questionNumber ?? extractQuestionNumber(box.label);
  if (isGroup && box.matchValue && box.label.trim().toLowerCase() === box.matchValue.trim().toLowerCase()) {
    return qNum ? `Question ${qNum.replace(/^Q/i, "")}` : (box.dataKey ?? box.fieldName);
  }
  return box.label || box.fieldName;
}

function buildMissingItem(box: PdfFormFieldBox, opts?: { options?: string[]; reason?: PdfFillMissingItem["reason"]; isGroup?: boolean }): PdfFillMissingItem {
  const key = box.dataKey ?? `unmapped:${box.id}`;
  return {
    dataKey: key, label: resolveMissingLabel(box, Boolean(opts?.isGroup)), fieldName: box.fieldName, boxId: box.id, page: box.page,
    hasDbField: Boolean(box.dataKey && IDENTITY_SAVEABLE_KEYS.has(box.dataKey)),
    saveableKey: box.dataKey && IDENTITY_SAVEABLE_KEYS.has(box.dataKey) ? box.dataKey : null,
    inputType: getInputKind(box),
    questionNumber: box.questionNumber ?? extractQuestionNumber(box.label),
    options: opts?.options ?? box.options,
    reason: opts?.reason ?? "missing",
  };
}

function parseQuestionSortKey(m: PdfFillMissingItem): [number, number, string] {
  const q = m.questionNumber ?? "";
  const match = /^Q(\d+)([a-z]*)$/i.exec(q);
  if (match) return [m.page, Number(match[1]), match[2].toLowerCase()];
  return [m.page, 999, m.label.toLowerCase()];
}

function sortMissingInPaperOrder(items: PdfFillMissingItem[]): PdfFillMissingItem[] {
  return [...items].sort((a, b) => {
    const [ap, an, al] = parseQuestionSortKey(a);
    const [bp, bn, bl] = parseQuestionSortKey(b);
    return ap !== bp ? ap - bp : an !== bn ? an - bn : al.localeCompare(bl);
  });
}

function isStudentAdult(ctx: PdfFillContext): boolean {
  const raw = resolvePdfDataValue(ctx, "identity.birth_date");
  if (!raw) return false;
  const iso = normalizePdfDateInput(raw);
  if (!iso) return false;
  const dob = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age >= 18;
}

function isYesFlag(ctx: PdfFillContext, key: string): boolean {
  const val = resolvePdfDataValue(ctx, key);
  return Boolean(val && doesSemanticChoiceMatch(val, "OUI"));
}

const OPTIONAL_KEYS = new Set(["student.previous_last_names", "identity.birth_nationality"]);
const RESIDENCE_KEYS = new Set(["identity.residence_permit", "identity.residence_permit_issue_date", "identity.residence_permit_expiry"]);
const CONDITIONAL_PARENT: Record<string, string> = {
  "stay.scholarship_details": "stay.scholarship_flag",
  "stay.sponsor_details": "stay.financial_sponsor",
  "stay.family_details": "stay.family_in_host_country",
  "stay.previous_stay_details": "stay.previous_long_stays",
  "stay.previous_stay_addresses": "stay.previous_long_stays",
};

/**
 * B4: "Does not apply" is NOT "missing". Skips optional Q2/Q7b, Q10 for adults (18+),
 * Q20 unless living abroad, and Q29c/Q30b/Q31b/Q32b/Q32c unless their parent checkbox is OUI.
 */
function shouldSkipNonApplicable(ctx: PdfFillContext, box: PdfFormFieldBox): boolean {
  const key = box.dataKey;
  if (!key) return false;
  if (resolvePdfDataValue(ctx, key)) return false;
  if (OPTIONAL_KEYS.has(key)) return true;
  if (key === "stay.minor_guardian" && isStudentAdult(ctx)) return true;
  if (RESIDENCE_KEYS.has(key) && !isYesFlag(ctx, "identity.lives_abroad")) return true;
  const parent = CONDITIONAL_PARENT[key];
  if (parent && !isYesFlag(ctx, parent)) return true;
  return false;
}

function fillFlatBox(
  pages: PDFPage[], box: PdfFormFieldBox, raw: string, formatted: string,
  fonts: { latin: PDFFont; arabic: PDFFont }, warnings: PdfFillWarning[],
): boolean {
  const page = pages[box.page];
  if (!page) { warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "field_missing" }); return false; }
  const { width: pw, height: ph } = page.getSize();
  const boxH = box.height * ph;
  if (box.fieldType === "checkbox" || box.fieldType === "radio") {
    if (!doesCheckboxValueMatch(raw, box)) return false;
    return drawBidiTextInBox({ page, text: "X", fonts, x: box.x * pw, y: ph - box.y * ph - boxH, width: box.width * pw, height: boxH, preferredFontSize: box.fontSize ?? Math.max(7, Math.min(11, boxH * 0.9)), align: "center" }).drawn;
  }
  const res = drawBidiTextInBox({ page, text: formatted, fonts, x: box.x * pw, y: ph - box.y * ph - boxH, width: box.width * pw, height: boxH, preferredFontSize: box.fontSize ?? 9, align: box.align, multiline: box.multiline ?? boxH >= 18 });
  if (!res.drawn) { warnings.push({ fieldName: box.fieldName, boxId: box.id, label: box.label, reason: "does_not_fit", attemptedValue: formatted }); return false; }
  return true;
}

function isGroupedFlatCheckbox(box: PdfFormFieldBox, form: PDFForm | null): boolean {
  return !form && (box.fieldType === "checkbox" || box.fieldType === "radio") && Boolean(box.dataKey);
}

function applyCheckboxGroup(params: {
  boxes: PdfFormFieldBox[]; pages: PDFPage[]; fonts: { latin: PDFFont; arabic: PDFFont };
  context: PdfFillContext; missingFields: PdfFillMissingItem[]; warnings: PdfFillWarning[];
}): { filled: number; answered: boolean } {
  const first = params.boxes[0];
  const raw = resolvePdfDataValue(params.context, first.dataKey!);
  const options = Array.from(new Set(params.boxes.map((b) => b.matchValue || b.label || b.fieldName).filter(Boolean)));
  if (!raw) { params.missingFields.push(buildMissingItem(first, { options, isGroup: true })); return { filled: 0, answered: false }; }
  // B5: A single-choice question NEVER gets two X. If >= 2 boxes match, tick NONE and ask staff.
  const matched = params.boxes.filter((b) => doesCheckboxValueMatch(raw, b));
  if (matched.length !== 1) {
    params.warnings.push({ fieldName: first.fieldName, boxId: first.id, label: first.label, reason: "option_unmatched", attemptedValue: raw });
    params.missingFields.push(buildMissingItem(first, { options, reason: matched.length > 1 ? "ambiguous_choice" : "missing", isGroup: true }));
    return { filled: 0, answered: false };
  }
  const ok = fillFlatBox(params.pages, matched[0], raw, raw, params.fonts, params.warnings);
  return { filled: ok ? 1 : 0, answered: ok };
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
  if (!box.dataKey || shouldSkipNonApplicable(params.context, box)) return { filled: false, countedAsQuestion: false, answered: false };
  const raw = resolvePdfDataValue(params.context, box.dataKey);
  if (!raw) { params.missingFields.push(buildMissingItem(box)); return { filled: false, countedAsQuestion: true, answered: false }; }
  // B6: French visa form must be in Latin letters — never print Arabic, ask staff instead.
  if (box.latinOnly && containsArabicText(raw)) {
    params.missingFields.push(buildMissingItem(box, { reason: "arabic_latin_required" }));
    return { filled: false, countedAsQuestion: true, answered: false };
  }
  const formatted = formatMappedPdfValue(raw, box);
  if (!params.form) {
    const filled = fillFlatBox(params.pages, box, raw, formatted, params.fonts, params.warnings);
    return { filled, countedAsQuestion: true, answered: !params.warnings.some((w) => w.boxId === box.id) };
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

function groupCheckboxKey(box: PdfFormFieldBox, form: PDFForm | null): string | null {
  if (box.studentToComplete || isStudentToCompleteField(box.fieldName, box.label, box.dataKey)) return null;
  if (!isGroupedFlatCheckbox(box, form)) return null;
  return `${box.questionNumber ?? extractQuestionNumber(box.label) ?? `p${box.page}`}::${box.dataKey}`;
}

function appendCerfaExtras(mapping: PdfFormFieldBox[], ctx: PdfFillContext, missingFields: PdfFillMissingItem[], studentToComplete: string[]) {
  const hasResidence = mapping.some((b) => b.dataKey && RESIDENCE_KEYS.has(b.dataKey));
  if (hasResidence && !resolvePdfDataValue(ctx, "identity.lives_abroad")) {
    missingFields.push({ dataKey: "identity.lives_abroad", label: "Réside dans un pays autre que celui de sa nationalité ?", fieldName: "lives_abroad", boxId: "virtual-q20-lives-abroad", page: 0, hasDbField: false, saveableKey: null, inputType: "choice", questionNumber: "Q20", options: ["OUI", "NON"], reason: "missing" });
  }
  if (mapping.some((b) => b.id.startsWith("cerfa-"))) {
    for (const item of CERFA_HAND_ONLY_ITEMS) if (!studentToComplete.includes(item)) studentToComplete.push(item);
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
    const gKey = groupCheckboxKey(box, form);
    if (gKey) { cbGroups.set(gKey, [...(cbGroups.get(gKey) ?? []), box]); continue; }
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
  appendCerfaExtras(params.mapping, params.context, missingFields, studentToComplete);
  return { pdfBytes: await doc.save(), missingFields: sortMissingInPaperOrder(missingFields), studentToComplete, warnings, filledCount, totalQuestions, answeredCount };
}
