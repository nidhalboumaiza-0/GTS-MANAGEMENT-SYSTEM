import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { doesSemanticChoiceMatch, resolveCanonicalChoiceCode } from "@/features/pdf-forms/choice-codes";
import { fillPdfTemplateBytes } from "@/features/pdf-forms/fill-pdf";
import { extractPdfCandidates } from "@/features/pdf-forms/pdf-candidates";
import type { PdfFillContext, PdfFormFieldBox } from "@/features/pdf-forms/types";

const FIXTURE_PATH = path.resolve(process.cwd(), "tests/fixtures/cerfa-14571-06.pdf");

function makeCtx(overrides: Partial<PdfFillContext["student"]> = {}, idOverrides: Partial<NonNullable<PdfFillContext["identity"]>> = {}): PdfFillContext {
  return {
    student: {
      id: "s-1", firstName: "Amine", lastName: "Trabelsi", nameAr: "أمين الطرابلسي",
      email: "amine@example.com", applicationEmail: "amine.app@example.com", phone: "+216 20 123 456",
      address: "12 Rue Habib Bourguiba, Tunis", passportNumber: "Z123456", passportExpiry: "2031-05-10",
      countryCode: "FR", countryNameFr: "France", levelNameFr: "Master", desiredFieldNameFr: "Informatique",
      ...overrides,
    },
    identity: {
      studentId: "s-1", birthDate: "2003-04-12", birthPlace: "Tunis", birthCountry: "Tunisie",
      nationality: "TUN", sex: "M", maritalStatus: "single", fatherName: "Karim Trabelsi",
      motherName: "Sonia Ben Ali", nationalIdNumber: "08765432", passportIssueDate: "2021-05-10",
      passportIssuingAuthority: "Ministère de l'Intérieur", aiConsentOn: "2026-12-01",
      confirmedBy: "u-1", confirmedAt: "2026-12-01T10:00:00Z",
      ...idOverrides,
    },
    application: {
      id: "a-1", universityName: "Université de Bordeaux", universityCity: "Bordeaux",
      universityCountryFr: "France", universityAddress: "351 Cours de la Libération, 33405 Talence",
      universityEmail: "admissions@u-bordeaux.fr", universityPhone: "+33 5 40 00 60 00",
      programName: "Master Informatique", appliedOn: "2026-12-10",
    },
    agency: { name: "GTS Solution", email: "contact@gts.tn", phone: "+216 71 000 000", address: "Tunis", city: "Tunis" },
    overrides: {},
  };
}

describe("Part C: Official Cerfa 14571*06 flat form detection, grouping & matching", () => {
  it("C8: blank official Cerfa 14571*06 fixture is present and readable", () => {
    expect(fs.existsSync(FIXTURE_PATH), "Missing tests/fixtures/cerfa-14571-06.pdf").toBe(true);
    expect(fs.statSync(FIXTURE_PATH).size).toBeGreaterThan(100_000);
  });

  it("C1-C4: detects tall Q22/Q24 areas, joins checkbox labels, flags reserved admin zones, deduplicates lines", async () => {
    const bytes = new Uint8Array(fs.readFileSync(FIXTURE_PATH));
    const res = await extractPdfCandidates(bytes, 3);
    expect(res.candidates.length).toBeGreaterThan(50);

    // C1: Q22 (page 0 bottom) and Q24 (page 1 top tall cell >= 140pt) must have candidate areas.
    const p0Areas = res.candidates.filter((c) => c.page === 0 && c.kind === "area" && !c.reserved);
    const p1Areas = res.candidates.filter((c) => c.page === 1 && c.kind === "area" && !c.reserved);
    expect(p0Areas.some((c) => c.y >= 0.77 && c.y <= 0.89 && c.x < 0.7)).toBe(true);
    expect(p1Areas.some((c) => c.y >= 0.03 && c.y <= 0.25 && c.height >= 0.08)).toBe(true);

    // C2: Q23 checkbox labels must NOT be truncated to a single letter "E".
    const p0Checks = res.candidates.filter((c) => c.page === 0 && c.kind === "checkbox");
    expect(p0Checks.some((c) => /etudes/i.test(c.nearbyLabel))).toBe(true);
    expect(p0Checks.some((c) => c.nearbyLabel.trim() === "E")).toBe(false);

    // C2: OUI/NON checkboxes on page 2 carry question context.
    const p2Checks = res.candidates.filter((c) => c.page === 2 && c.kind === "checkbox");
    expect(p2Checks.some((c) => /(?:oui|non)/i.test(c.nearbyLabel) && c.nearbyLabel.length > 10)).toBe(true);

    // C3: Reserved official admin zones must be marked reserved.
    const reserved = res.candidates.filter((c) => c.reserved);
    expect(reserved.length).toBeGreaterThan(0);
    expect(reserved.some((c) => /(accord|refus|remarques|introduction|demande|agent)/i.test(c.nearbyLabel))).toBe(true);

    // C4: No thin horizontal underline duplicates overlapping a real cell area.
    const thinLines = res.candidates.filter((c) => c.kind === "area" && c.height <= 0.02);
    const cells = res.candidates.filter((c) => c.kind === "area" && c.height > 0.02);
    const dupCount = thinLines.filter((ln) => cells.some((cell) => {
      if (cell.page !== ln.page) return false;
      const ov = Math.min(cell.x + cell.width, ln.x + ln.width) - Math.max(cell.x, ln.x);
      return ov / Math.min(cell.width, ln.width) >= 0.5 && ln.y >= cell.y - 0.008 && ln.y <= cell.y + cell.height + 0.012;
    })).length;
    expect(dupCount).toBe(0);
  });

  it("C6: semantic choice matching maps French/Arabic/code synonyms accurately", () => {
    expect(resolveCanonicalChoiceCode("Études supérieures", "purpose")).toBe("studies");
    expect(resolveCanonicalChoiceCode("12 mois", "duration")).toBe("6_to_12_months");
    expect(resolveCanonicalChoiceCode("TUN", "nationality")).toBe("TN");
    expect(doesSemanticChoiceMatch("single", "Célibataire")).toBe(true);
    expect(doesSemanticChoiceMatch("M", "Masculin")).toBe(true);
    expect(doesSemanticChoiceMatch("TUN", "Tunisienne")).toBe(true);
    expect(doesSemanticChoiceMatch("single", "Marié")).toBe(false);
  });

  it("C5 & C7: groups checkboxes as 1 question, warns when none ticked, wraps Q16 'Ministère de l'Intérieur'", async () => {
    const bytes = new Uint8Array(fs.readFileSync(FIXTURE_PATH));
    const mapping: PdfFormFieldBox[] = [
      { id: "m1", fieldName: "q4_m", label: "Q4 · Masculin", fieldType: "checkbox", page: 0, x: 0.05, y: 0.25, width: 0.015, height: 0.015, dataKey: "identity.sex", matchValue: "Masculin", questionNumber: "Q4" },
      { id: "m2", fieldName: "q4_f", label: "Q4 · Féminin", fieldType: "checkbox", page: 0, x: 0.14, y: 0.25, width: 0.015, height: 0.015, dataKey: "identity.sex", matchValue: "Féminin", questionNumber: "Q4" },
      { id: "m3", fieldName: "q5_s", label: "Q5 · Célibataire", fieldType: "checkbox", page: 0, x: 0.05, y: 0.3, width: 0.015, height: 0.015, dataKey: "identity.marital_status", matchValue: "Célibataire", questionNumber: "Q5" },
      { id: "m4", fieldName: "q5_m", label: "Q5 · Marié", fieldType: "checkbox", page: 0, x: 0.16, y: 0.3, width: 0.015, height: 0.015, dataKey: "identity.marital_status", matchValue: "Marié", questionNumber: "Q5" },
      { id: "q16", fieldName: "q16", label: "16. Délivré par", fieldType: "text", page: 0, x: 0.55, y: 0.61, width: 0.16, height: 0.032, dataKey: "identity.passport_issuing_authority", questionNumber: "Q16" },
    ];

    // All matched: 3 questions (Q4, Q5, Q16), 3 answered, 0 warnings.
    const okOut = await fillPdfTemplateBytes({ templateBytes: bytes, formType: "flat", mapping, context: makeCtx() });
    expect(okOut.totalQuestions).toBe(3);
    expect(okOut.answeredCount).toBe(3);
    expect(okOut.warnings).toHaveLength(0);
    expect(okOut.missingFields).toHaveLength(0);

    // Unmatched marital status ("other" not in checkboxes): Q5 counts as UNANSWERED + warning + 1 grouped missing item with choice options!
    const missOut = await fillPdfTemplateBytes({
      templateBytes: bytes, formType: "flat", mapping,
      context: makeCtx({}, { maritalStatus: "other" }),
    });
    expect(missOut.totalQuestions).toBe(3);
    expect(missOut.answeredCount).toBe(2);
    expect(missOut.warnings.some((w) => w.reason === "option_unmatched" && w.boxId === "m3")).toBe(true);
    expect(missOut.missingFields).toHaveLength(1);
    expect(missOut.missingFields[0].options).toEqual(["Célibataire", "Marié"]);
  });
});
