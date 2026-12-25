import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { doesSemanticChoiceMatch, parseDurationMonths } from "@/features/pdf-forms/choice-codes";
import { fillPdfTemplateBytes } from "@/features/pdf-forms/fill-pdf";
import { extractPdfCandidates } from "@/features/pdf-forms/pdf-candidates";
import { CERFA_14571_06_MAPPING, CERFA_14571_06_SHA256, getVerifiedPresetByHash } from "@/features/pdf-forms/presets/cerfa-14571-06";
import { formatMissingQuestionTitle } from "@/features/pdf-forms/components/forms-preview-panel";
import type { PdfFillContext } from "@/features/pdf-forms/types";

const FIXTURE = path.resolve(process.cwd(), "tests/fixtures/cerfa-14571-06.pdf");

function makeCtx(patch: {
  student?: Partial<PdfFillContext["student"]>;
  identity?: Partial<NonNullable<PdfFillContext["identity"]>>;
  overrides?: Record<string, string>;
}): PdfFillContext {
  return {
    student: {
      id: "s-1", firstName: "Amine", lastName: "Trabelsi", nameAr: "أمين الطرابلسي",
      email: "amine@example.com", applicationEmail: "amine@example.com", phone: "+216 20 123 456",
      address: "12 Rue Habib Bourguiba, 1001 Tunis", passportNumber: "Z123456", passportExpiry: "2031-05-10",
      countryCode: "FR", countryNameFr: "France", levelNameFr: "Master", desiredFieldNameFr: "Informatique",
      ...patch.student,
    },
    identity: {
      studentId: "s-1", birthDate: "2003-04-12", birthPlace: "Tunis", birthCountry: "Tunisie",
      nationality: "TUN", sex: "M", maritalStatus: "single", fatherName: "Karim Trabelsi",
      motherName: "Sonia Ben Ali", nationalIdNumber: "08765432", passportIssueDate: "2021-05-10",
      passportIssuingAuthority: "Ministère de l'Intérieur", aiConsentOn: "2026-12-01",
      confirmedBy: "u-1", confirmedAt: "2026-12-01T10:00:00Z",
      ...patch.identity,
    },
    application: {
      id: "a-1", universityName: "Université de Bordeaux", universityCity: "Bordeaux",
      universityCountryFr: "France", universityAddress: "351 Cours de la Libération, 33405 Talence",
      universityEmail: "admissions@u-bordeaux.fr", universityPhone: "+33 5 40 00 60 00",
      programName: "Master Informatique", appliedOn: "2026-12-10",
    },
    agency: { name: "GTS Solution", email: "contact@gts.tn", phone: "+216 71 000 000", address: "Tunis", city: "Tunis" },
    overrides: patch.overrides ?? {},
  };
}

describe("Part B: Cerfa 14571*06 preset, rules B2-B8 & detector Q22", () => {
  it("B2: recognises official Cerfa 14571*06 strictly by SHA-256", () => {
    const bytes = fs.readFileSync(FIXTURE);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    expect(hash).toBe(CERFA_14571_06_SHA256);
    expect(getVerifiedPresetByHash(hash)?.id).toBe("cerfa-14571-06");
    expect(getVerifiedPresetByHash("deadbeef")).toBeNull();
  });

  it("B5: matches exact printed Cerfa labels, durations as months, and never maps Stage/Privé/Séparé to Autre", () => {
    expect(parseDurationMonths("10 mois")).toBe(10);
    expect(parseDurationMonths("1 an")).toBe(12);
    expect(parseDurationMonths("2 ans")).toBe(24);
    expect(parseDurationMonths("18 months")).toBe(18);
    expect(doesSemanticChoiceMatch("12 mois", "Entre 6 mois et un an")).toBe(true);
    expect(doesSemanticChoiceMatch("12 mois", "Supérieure à un an")).toBe(false);
    expect(doesSemanticChoiceMatch("2 ans", "Supérieure à un an")).toBe(true);
    expect(doesSemanticChoiceMatch("married", "Marié(e)")).toBe(true);
    expect(doesSemanticChoiceMatch("divorced", "Divorcé(e)")).toBe(true);
    expect(doesSemanticChoiceMatch("widowed", "Veuf(ve)")).toBe(true);
    expect(doesSemanticChoiceMatch("separated", "Autre")).toBe(false);
    expect(doesSemanticChoiceMatch("private_visitor", "Autre (à préciser)")).toBe(false);
    expect(doesSemanticChoiceMatch("internship", "Autre (à préciser)")).toBe(false);
  });

  it("B4, B5, B6 & B9: single man, married woman, 12 mois, 2 ans, 17yo minor, and Arabic address", async () => {
    const bytes = new Uint8Array(fs.readFileSync(FIXTURE));

    // Adult single man, 12 mois, NO scholarship/sponsor/family/previous stay -> Q2, Q7b, Q10, Q20, Q29c, Q30b, Q31b, Q32b, Q32c are NOT missing!
    const singleMan = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ overrides: { "stay.length_of_stay": "12 mois", "stay.scholarship_flag": "NON", "stay.financial_sponsor": "NON", "stay.family_in_host_country": "NON", "stay.previous_long_stays": "NON" } }),
    });
    const missingKeys = singleMan.missingFields.map((m) => m.dataKey);
    expect(missingKeys).not.toContain("student.previous_last_names");
    expect(missingKeys).not.toContain("identity.birth_nationality");
    expect(missingKeys).not.toContain("stay.minor_guardian");
    expect(missingKeys).not.toContain("identity.residence_permit");
    expect(missingKeys).not.toContain("stay.scholarship_details");
    expect(missingKeys).not.toContain("stay.sponsor_details");
    expect(missingKeys).not.toContain("stay.family_details");
    expect(missingKeys).not.toContain("stay.previous_stay_details");
    expect(singleMan.warnings).toHaveLength(0);

    // Married woman, 2 ans -> zero warnings, exact semantic checkboxes tick without duplicate X.
    const marriedWoman = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ identity: { sex: "F", maritalStatus: "married" }, overrides: { "stay.length_of_stay": "2 ans" } }),
    });
    expect(marriedWoman.warnings).toHaveLength(0);

    // 17-year-old minor -> Q10 (stay.minor_guardian) IS required and appears in missingFields!
    const minorYear = new Date().getUTCFullYear() - 17;
    const minor = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ identity: { birthDate: `${minorYear}-06-15` } }),
    });
    expect(minor.missingFields.map((m) => m.dataKey)).toContain("stay.minor_guardian");

    // B6: Arabic address MUST NOT be printed -> goes to missingFields with reason "arabic_latin_required"!
    const arAddr = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ student: { address: "12 شارع الحبيب بورقيبة، تونس" } }),
    });
    const addrItem = arAddr.missingFields.find((m) => m.dataKey === "student.address");
    expect(addrItem?.reason).toBe("arabic_latin_required");
  });

  it("B8 & B9: detector finds Q22 area (y in 0.81..0.89), reserves photo & admin column, and never duplicates Q23 label", async () => {
    const bytes = new Uint8Array(fs.readFileSync(FIXTURE));
    const res = await extractPdfCandidates(bytes, 3);
    const p0Areas = res.candidates.filter((c) => c.page === 0 && c.kind === "area" && !c.reserved);
    // Q22 specifically (NOT Q21 at y=0.774!)
    expect(p0Areas.some((c) => c.y >= 0.81 && c.y <= 0.89 && c.x < 0.7)).toBe(true);
    // Photo box & DECISION DU POSTE reserved
    expect(res.candidates.filter((c) => c.page === 0 && c.x >= 0.72 && !c.reserved)).toHaveLength(0);
    // Q23 checkbox labels: "Etablissement familial" must appear at most once (not on "Activité professionnelle")
    const ef = res.candidates.filter((c) => c.page === 0 && c.kind === "checkbox" && /etablissement familial/i.test(c.nearbyLabel));
    expect(ef.length).toBeLessThanOrEqual(1);
  });

  it("A2 & A8: questionLabel never uses an option, removes doubled numbers, sorts paper order, and asks Q20 when lives_abroad=OUI", async () => {
    const bytes = new Uint8Array(fs.readFileSync(FIXTURE));
    const empty = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ identity: { sex: null, maritalStatus: null } }),
    });
    const q8 = empty.missingFields.find((m) => m.questionNumber === "Q8");
    const q9 = empty.missingFields.find((m) => m.questionNumber === "Q9");
    const q29b = empty.missingFields.find((m) => m.questionNumber === "Q29b");
    const q30a = empty.missingFields.find((m) => m.questionNumber === "Q30a");
    const q31a = empty.missingFields.find((m) => m.questionNumber === "Q31a");
    const q32a = empty.missingFields.find((m) => m.questionNumber === "Q32a");
    expect(q8?.label).toBe("Sexe");
    expect(q9?.label).toBe("État civil");
    expect(q29b?.label).toMatch(/bourse/i);
    expect(q30a?.label).toMatch(/pris\(e\) en charge/i);
    expect(q31a?.label).toMatch(/membres de votre famille/i);
    expect(q32a?.label).toMatch(/trois mois/i);
    expect(formatMissingQuestionTitle({ questionNumber: "Q4", label: "4. Date de naissance" })).toBe("4. Date de naissance");
    expect(formatMissingQuestionTitle({ questionNumber: "Q8", label: "Sexe" })).toBe("Q8 · Sexe");
    // Paper order: Q8 before Q9 before Q20 (lives_abroad)
    const idx8 = empty.missingFields.findIndex((m) => m.questionNumber === "Q8");
    const idx9 = empty.missingFields.findIndex((m) => m.questionNumber === "Q9");
    const idx20 = empty.missingFields.findIndex((m) => m.dataKey === "identity.lives_abroad");
    expect(idx8).toBeGreaterThanOrEqual(0);
    expect(idx8).toBeLessThan(idx9);
    expect(idx9).toBeLessThan(idx20);
    // Hand-only items always listed
    expect(empty.studentToComplete.join(" ")).toMatch(/Photo d'identité/i);
    expect(empty.studentToComplete.join(" ")).toMatch(/signature/i);
    expect(empty.studentToComplete.join(" ")).toMatch(/Question 28/i);
    expect(empty.studentToComplete.join(" ")).toMatch(/Question 20/i);

    // When lives_abroad=OUI, Q20a/b/c are asked; when NON, skipped
    const abroadYes = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ overrides: { "identity.lives_abroad": "OUI" } }),
    });
    expect(abroadYes.missingFields.map((m) => m.dataKey)).toContain("identity.residence_permit");
    const abroadNo = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping: CERFA_14571_06_MAPPING,
      context: makeCtx({ overrides: { "identity.lives_abroad": "NON" } }),
    });
    expect(abroadNo.missingFields.map((m) => m.dataKey)).not.toContain("identity.residence_permit");
  });
});
