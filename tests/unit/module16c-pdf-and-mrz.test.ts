import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildBidiVisualRuns } from "@/features/pdf-forms/bidi-draw";
import { normalizePdfDateInput } from "@/features/pdf-forms/data-keys";
import { fillPdfTemplateBytes } from "@/features/pdf-forms/fill-pdf";
import { computeMrzCheckDigit, parseAndVerifyTd3Mrz } from "@/features/pdf-forms/mrz";
import { compareMrzWithExtracted } from "@/features/pdf-forms/mrz-compare";
import { inspectUploadedPdf } from "@/features/pdf-forms/pdf-inspect";
import type { PassportExtractedFields, PdfFillContext, PdfFormFieldBox } from "@/features/pdf-forms/types";
import { assertSafeForAi } from "@/lib/ai/sensitive-guard";
import { AiSensitiveDataError } from "@/lib/ai/errors";
import { getStudentIdentityTool } from "@/features/assistant/tools/identity-tool";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

function makeValidTd3Mrz() {
  const line1 = "P<TUNTRABELSI<<MOHAMED<AMINE<<<<<<<<<<<<<<<<";
  const doc = "AB123456<";
  const docCd = computeMrzCheckDigit(doc);
  const birth = "030412";
  const birthCd = computeMrzCheckDigit(birth);
  const exp = "330601";
  const expCd = computeMrzCheckDigit(exp);
  const pers = "<<<<<<<<<<<<<<";
  const persCd = "<";
  const comp = computeMrzCheckDigit(`${doc}${docCd}${birth}${birthCd}${exp}${expCd}${pers}${persCd}`);
  const line2 = `${doc}${docCd}TUN${birth}${birthCd}M${exp}${expCd}${pers}${persCd}${comp}`;
  return { line1, line2 };
}

const SAMPLE_CTX: PdfFillContext = {
  student: {
    id: "11111111-1111-4111-8111-111111111111",
    firstName: "Élodie Amine",
    lastName: "Trabelsi",
    nameAr: "تونس 12/04/2005",
    email: "demo@example.tn",
    applicationEmail: null,
    phone: "+216 20 123 456",
    address: "12 Rue de la République",
    passportNumber: "AB123456",
    passportExpiry: "2033-06-01",
    countryCode: "fr",
    countryNameFr: "France",
    levelNameFr: "Master",
    desiredFieldNameFr: "Informatique",
  },
  identity: {
    studentId: "11111111-1111-4111-8111-111111111111",
    birthDate: "2003-04-12",
    birthPlace: "Tunis",
    birthCountry: "Tunisie",
    nationality: "Tunisienne",
    sex: "M",
    maritalStatus: "single",
    fatherName: null,
    motherName: null,
    nationalIdNumber: "09123456",
    passportIssueDate: "2023-06-01",
    passportIssuingAuthority: "Ministère de l'Intérieur",
    aiConsentOn: "2026-12-24",
    confirmedBy: null,
    confirmedAt: null,
  },
  application: { id: "app-1", universityName: "Université de Bordeaux", universityCity: "Bordeaux", universityCountryFr: "France", programName: "Master IA", appliedOn: "2027-01-10" },
  agency: { name: "GTS Solution", email: "contact@example.tn", phone: null, address: null, city: "Tunis" },
};

describe("Module 16C: MRZ, Rule 22 guard, BiDi, no-truncation, checkboxes, and Cerfa candidates", () => {
  it("validates TD3 MRZ check digits and flags MRZ vs visual disagreements (A12)", () => {
    const { line1, line2 } = makeValidTd3Mrz();
    const valid = parseAndVerifyTd3Mrz(line1, line2);
    expect(valid.detected).toBe(true);
    expect(valid.valid).toBe(true);

    const extracted: PassportExtractedFields = {
      firstName: "MOHAMED AMINE", lastName: "TRABELSI", birthDate: "2003-04-13", // mismatch!
      birthPlace: "Tunis", birthCountry: "Tunisie", nationality: "Tunisienne",
      sex: "F", // mismatch!
      passportNumber: "AB999999", // mismatch!
      passportIssueDate: "2023-06-01", passportExpiryDate: "2033-06-01",
      passportIssuingAuthority: "MI", nationalIdNumber: null, fatherName: null, motherName: null,
      mrzLine1: line1, mrzLine2: line2,
    };
    const mismatches = compareMrzWithExtracted(valid, extracted);
    expect(mismatches.map((m) => m.field)).toEqual(["passportNumber", "birthDate", "sex"]);
  });

  it("normalizes DD/MM/YYYY and YYYY-MM-DD dates to ISO (A7)", () => {
    expect(normalizePdfDateInput("12/04/2005")).toBe("2005-04-12");
    expect(normalizePdfDateInput("2005-04-12")).toBe("2005-04-12");
    expect(normalizePdfDateInput("99/99/2005")).toBeNull();
  });

  it("enforces Rule 22 identity guard & get_student_identity returns passport fields when enabled (A12)", async () => {
    const onOfficial = { AI_ALLOW_IDENTITY_DOCUMENTS: "true" };
    const offEnv = { AI_ALLOW_IDENTITY_DOCUMENTS: "false" };
    const thirdParty = { AI_ALLOW_IDENTITY_DOCUMENTS: "true", ANTHROPIC_BASE_URL: "https://openrouter.ai/api" };

    expect(() => assertSafeForAi({ documents: [{ code: "bank_statement" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: onOfficial })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: offEnv })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: thirdParty })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: null, env: onOfficial })).toThrow(AiSensitiveDataError);

    const blockedTool = await getStudentIdentityTool({ supabase: {} as SupabaseClient<Database> }, { studentId: SAMPLE_CTX.student.id }, offEnv);
    expect(blockedTool).toEqual({ error: "identity_ai_disabled" });

    const mockSb = {
      from: (tbl: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => tbl === "student_identity"
              ? { data: { student_id: SAMPLE_CTX.student.id, birth_date: "2003-04-12", ai_consent_on: "2026-12-24" }, error: null }
              : { data: { passport_number: "AB123456", passport_expiry: "2033-06-01" }, error: null },
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;
    const ok = await getStudentIdentityTool({ supabase: mockSb }, { studentId: SAMPLE_CTX.student.id }, onOfficial);
    expect(ok).toMatchObject({ found: true, identity: { passport_number: "AB123456", passport_expiry: "2033-06-01" } });
  });

  it("keeps dates LTR inside Arabic BiDi runs (12/04/2005 is never reversed)", () => {
    const runs = buildBidiVisualRuns("تونس 12/04/2005");
    expect(runs.map((r) => r.text).join("")).toContain("12/04/2005");
  });

  it("NEVER truncates overflowing AcroForm values, ticks matching checkboxes, routes Arabic through BiDi (A2, A3, A6)", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const form = doc.getForm();
    const last = form.createTextField("last_name"); last.setMaxLength(10); last.addToPage(page, { x: 50, y: 760, width: 150, height: 20 });
    const first = form.createTextField("first_name"); first.addToPage(page, { x: 50, y: 720, width: 150, height: 20 });
    const arabicField = form.createTextField("ar_line"); arabicField.addToPage(page, { x: 50, y: 680, width: 220, height: 22 });
    const chkM = form.createCheckBox("sex_m"); chkM.addToPage(page, { x: 50, y: 640, width: 16, height: 16 });
    const chkF = form.createCheckBox("sex_f"); chkF.addToPage(page, { x: 100, y: 640, width: 16, height: 16 });
    const father = form.createTextField("father_name"); father.addToPage(page, { x: 50, y: 600, width: 150, height: 20 });
    const sig = form.createTextField("student_signature"); sig.addToPage(page, { x: 50, y: 540, width: 150, height: 25 });
    const templateBytes = await doc.save();

    const mapping: PdfFormFieldBox[] = [
      { id: "1", fieldName: "last_name", label: "Nom", fieldType: "text", page: 0, x: 0.1, y: 0.1, width: 0.25, height: 0.03, dataKey: "student.last_name", uppercase: true, maxLength: 6 },
      { id: "2", fieldName: "first_name", label: "Prénom", fieldType: "text", page: 0, x: 0.1, y: 0.14, width: 0.25, height: 0.03, dataKey: "student.first_name" },
      { id: "3", fieldName: "ar_line", label: "Nom arabe", fieldType: "text", page: 0, x: 0.1, y: 0.18, width: 0.37, height: 0.03, dataKey: "student.name_ar" },
      { id: "4", fieldName: "sex_m", label: "Masculin", fieldType: "checkbox", page: 0, x: 0.1, y: 0.22, width: 0.03, height: 0.02, dataKey: "identity.sex", matchValue: "M" },
      { id: "5", fieldName: "sex_f", label: "Féminin", fieldType: "checkbox", page: 0, x: 0.18, y: 0.22, width: 0.03, height: 0.02, dataKey: "identity.sex", matchValue: "F" },
      { id: "6", fieldName: "father_name", label: "Père", fieldType: "text", page: 0, x: 0.1, y: 0.26, width: 0.25, height: 0.03, dataKey: "identity.father_name" },
      { id: "7", fieldName: "student_signature", label: "Signature", fieldType: "text", page: 0, x: 0.1, y: 0.3, width: 0.25, height: 0.03, dataKey: "manual.student_signature", studentToComplete: true },
    ];
    const outcome = await fillPdfTemplateBytes({ templateBytes, formType: "fillable", mapping, context: SAMPLE_CTX });
    expect(outcome.warnings.some((w) => w.fieldName === "last_name" && w.reason === "exceeds_max_length")).toBe(true);
    expect(outcome.missingFields.map((m) => m.dataKey)).toEqual(["identity.father_name"]);
    expect(outcome.studentToComplete).toEqual(["Signature"]);

    const outDoc = await PDFDocument.load(outcome.pdfBytes);
    const outForm = outDoc.getForm();
    // A2: MUST stay empty — NEVER sliced to "TRABEL"!
    expect(outForm.getTextField("last_name").getText() ?? "").toBe("");
    expect(outForm.getTextField("first_name").getText()).toBe("Élodie Amine");
    // A3: M ticked, F unchecked!
    expect(outForm.getCheckBox("sex_m").isChecked()).toBe(true);
    expect(outForm.getCheckBox("sex_f").isChecked()).toBe(false);
    // A6: Arabic field was drawn onto page and removed from AcroForm so viewers never reverse digits.
    expect(() => outForm.getTextField("ar_line")).toThrow();
    expect(outForm.getTextField("student_signature").getText() ?? "").toBe("");
  });

  it("detects candidate areas and checkboxes on official Cerfa 14571*06 (A4, A13)", async () => {
    const cerfaPath = path.resolve(process.env.USERPROFILE ?? "", ".gemini/antigravity/brain/ab7d4a19-a6ef-4de5-952c-5b564e0483cb/scratch/cerfa-14571.pdf");
    if (!fs.existsSync(cerfaPath)) return;
    const inspected = await inspectUploadedPdf(new Uint8Array(fs.readFileSync(cerfaPath)));
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;
    expect(inspected.formType).toBe("flat");
    expect(inspected.pageCount).toBe(3);
    expect(inspected.candidates.filter((c) => c.kind === "checkbox").length).toBeGreaterThan(20);
    expect(inspected.candidates.filter((c) => c.kind === "area").length).toBeGreaterThan(20);
    expect(inspected.scannedPages).toEqual([]);
  });
});
