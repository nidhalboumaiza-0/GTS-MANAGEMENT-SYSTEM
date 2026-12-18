import { describe, expect, it } from "vitest";
import {
  excludeSensitiveDocuments,
  isSensitiveFinancialDocument,
} from "@/features/documents/sensitive";
import {
  DOCUMENT_NAME_TO_CODE,
  extractScholarshipFieldMatch,
  isMesrsScholarship,
  resolveDocumentTypeCode,
} from "@/features/visa-scholarships/importer-mappings";
import {
  isNotesOnlyLongStayLink,
  mergeScholarshipEntry,
  mergeVisaScholarshipDatasets,
} from "@/features/visa-scholarships/importer-merge";
import { filterScholarshipsForStudent } from "@/features/visa-scholarships/scholarship-filter";
import type { ScholarshipCatalogItem } from "@/features/visa-scholarships/types";

function makeScholarship(overrides: Partial<ScholarshipCatalogItem> = {}): ScholarshipCatalogItem {
  return {
    id: "sch-1",
    name: "Test Scholarship",
    provider: "university",
    countryId: "c-fr",
    countryCode: "fr",
    countryName: "France",
    countryLabel: "France",
    universityId: null,
    universityName: null,
    levels: ["master"],
    fields: "Engineering",
    studyFieldIds: ["f-eng"],
    isAllFields: false,
    isMesrs: false,
    amountText: "1000 EUR",
    durationText: "1 year",
    deadlineText: null,
    url: null,
    eligibilityForTunisians: "yes",
    howToApply: null,
    notes: null,
    source: null,
    sourceUrls: [],
    lastCheckedAt: null,
    isActive: true,
    requirements: [],
    rawRequiredDocuments: [],
    ...overrides,
  };
}

describe("Module 8D: visa & scholarships unit tests", () => {
  it("marks financial documents sensitive and excludes them via excludeSensitiveDocuments", () => {
    const items = [
      { id: "1", documentCode: "passport", isSensitive: false },
      { id: "2", documentCode: "income_declaration", isSensitive: true },
      { id: "3", documentCode: "bank_statement", isSensitive: false },
      { id: "4", documentCode: "blocked_account", isSensitive: true },
      { id: "5", documentCode: "scholarship_letter", isSensitive: false },
      { id: "6", documentCode: "health_insurance", isSensitive: false },
    ];
    expect(isSensitiveFinancialDocument(items[0])).toBe(false);
    expect(isSensitiveFinancialDocument(items[1])).toBe(true);
    expect(isSensitiveFinancialDocument(items[2])).toBe(true);
    expect(isSensitiveFinancialDocument(items[3])).toBe(true);
    expect(isSensitiveFinancialDocument(items[4])).toBe(true);

    const safe = excludeSensitiveDocuments(items);
    expect(safe.map((i) => i.documentCode)).toEqual(["passport", "health_insurance"]);
  });

  it("maps documented names consistently and maps scholarship fields deterministically", () => {
    expect(DOCUMENT_NAME_TO_CODE["Passport"]).toBe("passport");
    expect(DOCUMENT_NAME_TO_CODE["Proof of financial means (blocked account)"]).toBe("blocked_account");
    expect(DOCUMENT_NAME_TO_CODE["Campus France Études en France attestation"]).toBe("platform_certificate");

    // Review fixes: 3 fixed mappings + 6 new document types
    expect(resolveDocumentTypeCode("Bank account details (RON IBAN)")).toBeNull();
    expect(resolveDocumentTypeCode("Hosting agreement (convention d'accueil)")).toBeNull();
    expect(resolveDocumentTypeCode("Diploma", ["licence"])).toBe("licence_diploma");
    expect(resolveDocumentTypeCode("Diploma", ["master"])).toBe("master_diploma");
    expect(resolveDocumentTypeCode("Diploma", ["licence", "master", "doctorat"])).toBeNull();

    expect(resolveDocumentTypeCode("Visa application form (VIDEX)")).toBe("visa_application_form");
    expect(resolveDocumentTypeCode("Long-stay visa application form (France-Visas)")).toBe("visa_application_form");
    expect(resolveDocumentTypeCode("Proof of payment of the CHF 200 administrative fee")).toBe("visa_fee_receipt");
    expect(resolveDocumentTypeCode("Round-trip travel reservation")).toBe("travel_reservation");
    expect(resolveDocumentTypeCode("Parental consent (notarised declaration)")).toBe("parental_consent");
    expect(resolveDocumentTypeCode("Research proposal")).toBe("research_proposal");
    expect(resolveDocumentTypeCode("Master thesis pre-proposal")).toBe("research_proposal");
    expect(resolveDocumentTypeCode("Proof of tuition fee payment")).toBe("tuition_fee_receipt");

    const fields = new Map([
      ["computer_science", "id-cs"],
      ["engineering", "id-eng"],
    ]);
    expect(extractScholarshipFieldMatch("all (master's)", fields)).toEqual({
      isAllFields: true,
      studyFieldIds: [],
    });
    expect(extractScholarshipFieldMatch("Engineering and computer science", fields)).toEqual({
      isAllFields: false,
      studyFieldIds: ["id-cs", "id-eng"],
    });
    expect(isMesrsScholarship("MESRS Bourse d'alternance", "government")).toBe(true);
  });

  it("merges additions without overwriting filled fields with null and detects notes-only visa links", () => {
    const merged = mergeScholarshipEntry(
      {
        name: "DSU",
        provider: "government",
        country: "Italy",
        amount: "7000 EUR",
        url: null,
        notes: "Initial note",
        last_checked: "2026-12-17",
      },
      {
        name: "DSU",
        amount: null,
        url: "https://example.it",
        notes: "Updated verification",
        last_checked: "2026-12-18",
      },
    );
    expect(merged.amount).toBe("7000 EUR");
    expect(merged.url).toBe("https://example.it");
    expect(merged.last_checked).toBe("2026-12-18");

    expect(
      isNotesOnlyLongStayLink({
        country: "Italy",
        visa_type: "doctorate",
        notes: "Same as the long-stay student visa entry for this country — no separate list published.",
        required_documents: null,
      }),
    ).toBe(true);

    const dsMerged = mergeVisaScholarshipDatasets(
      { visa: [{ country: "France", visa_type: "long_stay_student" }], scholarships: [] },
      {
        visa: [
          { country: "France", visa_type: "language_course", notes: "Same as the long-stay student visa" },
        ],
        scholarships: [{ name: "New Scholarship" }],
      },
    );
    expect(dsMerged.visas).toHaveLength(2);
    expect(dsMerged.scholarships).toHaveLength(1);
  });

  it("filters scholarships by country, level, and desired field while always showing active MESRS and hiding inactive", () => {
    const frEng = makeScholarship({ id: "fr-eng", countryId: "c-fr", levels: ["master"], studyFieldIds: ["f-eng"] });
    const frBio = makeScholarship({ id: "fr-bio", countryId: "c-fr", levels: ["master"], studyFieldIds: ["f-bio"] });
    const deEng = makeScholarship({ id: "de-eng", countryId: "c-de", levels: ["master"], studyFieldIds: ["f-eng"] });
    const mesrs = makeScholarship({
      id: "mesrs",
      countryId: null,
      countryLabel: "Multiple",
      levels: ["doctorat"],
      studyFieldIds: ["f-bio"],
      isMesrs: true,
    });
    const inactive = makeScholarship({ id: "pt-no", countryId: "c-fr", isAllFields: true, isActive: false });

    const filtered = filterScholarshipsForStudent({
      scholarships: [frEng, frBio, deEng, mesrs, inactive],
      studentCountryId: "c-fr",
      studentLevelCode: "ingenieur",
      studentDesiredFieldId: "f-eng",
    });

    expect(filtered.map((s) => s.id)).toEqual(["fr-eng", "mesrs"]);
  });
});
