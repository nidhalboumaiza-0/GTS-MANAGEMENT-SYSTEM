import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildBidiVisualRuns } from "@/features/pdf-forms/bidi-draw";
import { fillPdfTemplateBytes } from "@/features/pdf-forms/fill-pdf";
import { inspectUploadedPdf } from "@/features/pdf-forms/pdf-inspect";
import { computeMrzCheckDigit, parseAndVerifyTd3Mrz } from "@/features/pdf-forms/mrz";
import type { PdfFillContext, PdfFormFieldBox } from "@/features/pdf-forms/types";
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

describe("Module 16C: MRZ, Rule 22 identity guard, BiDi, and deterministic PDF filling", () => {
  it("validates TD3 MRZ check digits and flags a single wrong digit", () => {
    const { line1, line2 } = makeValidTd3Mrz();
    const valid = parseAndVerifyTd3Mrz(line1, line2);
    expect(valid.detected).toBe(true);
    expect(valid.valid).toBe(true);
    expect(valid.warnings).toEqual([]);
    expect(valid.fields.birthDate).toBe("2003-04-12");

    const bad = parseAndVerifyTd3Mrz(line1, `X${line2.slice(1)}`);
    expect(bad.detected).toBe(true);
    expect(bad.valid).toBe(false);
    expect(bad.warnings.length).toBeGreaterThan(0);
  });

  it("enforces Rule 22 identity guard (bank always blocked; passport needs switch, official host, feature, consent)", async () => {
    const onOfficial = { AI_ALLOW_IDENTITY_DOCUMENTS: "true" };
    const offEnv = { AI_ALLOW_IDENTITY_DOCUMENTS: "false" };
    const thirdParty = { AI_ALLOW_IDENTITY_DOCUMENTS: "true", ANTHROPIC_BASE_URL: "https://openrouter.ai/api" };

    expect(() => assertSafeForAi({ documents: [{ code: "bank_statement" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: onOfficial })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: offEnv })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: thirdParty })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: null, env: onOfficial })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "email_classify", aiConsentOn: "2026-12-24", env: onOfficial })).toThrow(AiSensitiveDataError);
    expect(() => assertSafeForAi({ documents: [{ code: "passport" }], feature: "passport_id_read", aiConsentOn: "2026-12-24", env: onOfficial })).not.toThrow();

    const blockedTool = await getStudentIdentityTool({ supabase: {} as SupabaseClient<Database> }, { studentId: SAMPLE_CTX.student.id }, offEnv);
    expect(blockedTool).toEqual({ error: "identity_ai_disabled" });
    const thirdPartyTool = await getStudentIdentityTool({ supabase: {} as SupabaseClient<Database> }, { studentId: SAMPLE_CTX.student.id }, thirdParty);
    expect(thirdPartyTool).toEqual({ error: "identity_ai_disabled" });
  });

  it("keeps dates LTR inside Arabic BiDi runs (12/04/2005 is never reversed)", () => {
    const runs = buildBidiVisualRuns("تونس 12/04/2005");
    const joined = runs.map((r) => r.text).join("");
    expect(joined).toContain("12/04/2005");
    expect(joined).not.toContain("5002/40/21");
  });

  it("fills fillable AcroForm fields exactly, leaves missing blank, and never fills signature", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const form = doc.getForm();
    const last = form.createTextField("last_name"); last.setMaxLength(10); last.addToPage(page, { x: 50, y: 760, width: 150, height: 20 });
    const first = form.createTextField("first_name"); first.addToPage(page, { x: 50, y: 720, width: 150, height: 20 });
    const day = form.createTextField("birth_dd"); day.addToPage(page, { x: 50, y: 680, width: 35, height: 20 });
    const mon = form.createTextField("birth_mm"); mon.addToPage(page, { x: 95, y: 680, width: 35, height: 20 });
    const yr = form.createTextField("birth_yyyy"); yr.addToPage(page, { x: 140, y: 680, width: 55, height: 20 });
    const chk = form.createCheckBox("agree_single"); chk.addToPage(page, { x: 50, y: 640, width: 16, height: 16 });
    const rad = form.createRadioGroup("sex_group"); rad.addOptionToPage("Homme", page, { x: 50, y: 600, width: 16, height: 16 }); rad.addOptionToPage("Femme", page, { x: 120, y: 600, width: 16, height: 16 });
    const dd = form.createDropdown("marital_list"); dd.addOptions(["Célibataire", "Marié(e)"]); dd.addToPage(page, { x: 50, y: 560, width: 120, height: 20 });
    const father = form.createTextField("father_name"); father.addToPage(page, { x: 50, y: 520, width: 150, height: 20 });
    const sig = form.createTextField("student_signature"); sig.addToPage(page, { x: 50, y: 460, width: 150, height: 25 });
    const templateBytes = await doc.save();

    const inspected = await inspectUploadedPdf(templateBytes);
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;
    expect(inspected.formType).toBe("fillable");

    const mapping: PdfFormFieldBox[] = [
      { id: "1", fieldName: "last_name", label: "Nom", fieldType: "text", page: 0, x: 0.1, y: 0.1, width: 0.25, height: 0.03, dataKey: "student.last_name", uppercase: true, maxLength: 6 },
      { id: "2", fieldName: "first_name", label: "Prénom", fieldType: "text", page: 0, x: 0.1, y: 0.14, width: 0.25, height: 0.03, dataKey: "student.first_name" },
      { id: "3", fieldName: "birth_dd", label: "Jour", fieldType: "text", page: 0, x: 0.1, y: 0.18, width: 0.06, height: 0.03, dataKey: "identity.birth_date", splitPart: "day" },
      { id: "4", fieldName: "birth_mm", label: "Mois", fieldType: "text", page: 0, x: 0.16, y: 0.18, width: 0.06, height: 0.03, dataKey: "identity.birth_date", splitPart: "month" },
      { id: "5", fieldName: "birth_yyyy", label: "Année", fieldType: "text", page: 0, x: 0.23, y: 0.18, width: 0.09, height: 0.03, dataKey: "identity.birth_date", splitPart: "year" },
      { id: "6", fieldName: "agree_single", label: "Célibataire", fieldType: "checkbox", page: 0, x: 0.1, y: 0.22, width: 0.03, height: 0.02, dataKey: "identity.marital_status", optionMap: { single: "checked" } },
      { id: "7", fieldName: "sex_group", label: "Sexe", fieldType: "radio", page: 0, x: 0.1, y: 0.26, width: 0.1, height: 0.02, dataKey: "identity.sex", options: ["Homme", "Femme"], optionMap: { M: "Homme", F: "Femme" } },
      { id: "8", fieldName: "marital_list", label: "État civil", fieldType: "dropdown", page: 0, x: 0.1, y: 0.3, width: 0.2, height: 0.03, dataKey: "identity.marital_status", options: ["Célibataire", "Marié(e)"], optionMap: { single: "Célibataire", married: "Marié(e)" } },
      { id: "9", fieldName: "father_name", label: "Père", fieldType: "text", page: 0, x: 0.1, y: 0.34, width: 0.25, height: 0.03, dataKey: "identity.father_name" },
      { id: "10", fieldName: "student_signature", label: "Signature", fieldType: "text", page: 0, x: 0.1, y: 0.4, width: 0.25, height: 0.03, dataKey: "manual.student_signature", studentToComplete: true },
    ];
    const outcome = await fillPdfTemplateBytes({ templateBytes, formType: "fillable", mapping, context: SAMPLE_CTX });
    expect(outcome.missingFields.map((m) => m.dataKey)).toEqual(["identity.father_name"]);
    expect(outcome.studentToComplete).toEqual(["Signature"]);
    expect(outcome.warnings.some((w) => w.fieldName === "last_name" && w.reason === "overflow")).toBe(true);

    const outDoc = await PDFDocument.load(outcome.pdfBytes);
    const outForm = outDoc.getForm();
    expect(outForm.getTextField("last_name").getText()).toBe("TRABEL");
    expect(outForm.getTextField("first_name").getText()).toBe("Élodie Amine");
    expect(outForm.getTextField("birth_dd").getText()).toBe("12");
    expect(outForm.getTextField("birth_mm").getText()).toBe("04");
    expect(outForm.getTextField("birth_yyyy").getText()).toBe("2003");
    expect(outForm.getCheckBox("agree_single").isChecked()).toBe(true);
    expect(outForm.getRadioGroup("sex_group").getSelected()).toBe("Homme");
    expect(outForm.getDropdown("marital_list").getSelected()).toEqual(["Célibataire"]);
    expect(outForm.getTextField("father_name").getText() ?? "").toBe("");
    expect(outForm.getTextField("student_signature").getText() ?? "").toBe("");
  });

  it("fills flat PDFs with French accents and Arabic + embedded date", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    const templateBytes = await doc.save();
    const mapping: PdfFormFieldBox[] = [
      { id: "1", fieldName: "fr_name", label: "Prénom", fieldType: "text", page: 0, x: 0.1, y: 0.1, width: 0.4, height: 0.035, dataKey: "student.first_name" },
      { id: "2", fieldName: "ar_name", label: "Nom arabe", fieldType: "text", page: 0, x: 0.1, y: 0.16, width: 0.4, height: 0.04, dataKey: "student.name_ar" },
    ];
    const outcome = await fillPdfTemplateBytes({ templateBytes, formType: "flat", mapping, context: SAMPLE_CTX });
    expect(outcome.filledCount).toBe(2);
    expect(outcome.pdfBytes.byteLength).toBeGreaterThan(templateBytes.byteLength);
  });
});
