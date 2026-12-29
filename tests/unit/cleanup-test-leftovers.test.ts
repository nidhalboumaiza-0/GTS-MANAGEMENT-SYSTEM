import { describe, expect, it } from "vitest";
import {
  assertDevProjectUrl,
  evaluateDocTypeDeletionSafety,
  evaluateUniversityDeletionSafety,
  matchesStrictTestDocTypeCode,
  matchesStrictTestPdfTemplateName,
  matchesStrictTestUniversityName,
} from "../../scripts/lib/test-leftover-rules";

describe("cleanup-test-leftovers strict pattern and safety guards", () => {
  it("refuses any project URL other than qefnicuuhtnakbuiujuq", () => {
    expect(() => assertDevProjectUrl("https://qefnicuuhtnakbuiujuq.supabase.co")).not.toThrow();
    expect(() => assertDevProjectUrl("https://prodproject123456.supabase.co")).toThrow(/Refusing to run cleanup/);
    expect(() => assertDevProjectUrl("")).toThrow(/Missing/);
  });

  it("matches only strict test prefix + 13-digit run ID and never real types or universities", () => {
    expect(matchesStrictTestDocTypeCode("cv_1797595684261")).toBe(true);
    expect(matchesStrictTestDocTypeCode("mod6_temp_1797595684261")).toBe(true);
    expect(matchesStrictTestDocTypeCode("zz_test_passport_1797595684261")).toBe(true);
    expect(matchesStrictTestDocTypeCode("cv")).toBe(false);
    expect(matchesStrictTestDocTypeCode("baccalaureate")).toBe(false);
    expect(matchesStrictTestDocTypeCode("cv_12345")).toBe(false);

    expect(matchesStrictTestUniversityName("ETH Mod9 1797585546001")).toBe(true);
    expect(matchesStrictTestUniversityName("Univ Mod15B 1797585546001")).toBe(true);
    expect(matchesStrictTestUniversityName("zz_test_uni_1797585546001")).toBe(true);
    // Crucial regression guard: "Karlsruhe" contains "rls" and must never match
    expect(matchesStrictTestUniversityName("Karlsruhe Institute of Technology (KIT)")).toBe(false);
    expect(matchesStrictTestUniversityName("University of Heidelberg (Ruprecht-Karls-Universität Heidelberg)")).toBe(false);
    expect(matchesStrictTestUniversityName("Sorbonne Université")).toBe(false);

    expect(matchesStrictTestPdfTemplateName("E2E Form 1798140730934")).toBe(true);
    expect(matchesStrictTestPdfTemplateName("CERFA 14571-06")).toBe(false);
  });

  it("refuses deleting a document_type that is in any list, has files, or non-missing status", () => {
    expect(
      evaluateDocTypeDeletionSafety({
        inRequirementsCount: 0,
        inVisaRequirementsCount: 0,
        inScholarshipRequirementsCount: 0,
        inUniversityDocTypesCount: 0,
        filesCount: 0,
        nonMissingStatuses: [],
      }),
    ).toEqual({ allowed: true, reasons: [] });

    const refused = evaluateDocTypeDeletionSafety({
      inRequirementsCount: 1,
      inVisaRequirementsCount: 0,
      inScholarshipRequirementsCount: 0,
      inUniversityDocTypesCount: 0,
      filesCount: 2,
      nonMissingStatuses: ["received"],
    });
    expect(refused.allowed).toBe(false);
    expect(refused.reasons).toHaveLength(3);
  });

  it("refuses deleting a university with applications, fees, contacts, reports, favourites, or scholarships", () => {
    expect(
      evaluateUniversityDeletionSafety({
        applicationsCount: 0,
        feesCount: 0,
        contactsCount: 0,
        reportsCount: 0,
        realFavouritesCount: 0,
        scholarshipsCount: 0,
      }),
    ).toEqual({ allowed: true, reasons: [] });

    const refused = evaluateUniversityDeletionSafety({
      applicationsCount: 1,
      feesCount: 0,
      contactsCount: 1,
      reportsCount: 0,
      realFavouritesCount: 1,
      scholarshipsCount: 0,
    });
    expect(refused.allowed).toBe(false);
    expect(refused.reasons).toHaveLength(3);
  });
});
