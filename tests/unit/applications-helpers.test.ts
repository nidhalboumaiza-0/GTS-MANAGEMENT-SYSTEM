import { describe, expect, it } from "vitest";
import {
  filterCascadeUniversities,
  resolveAutoTickedDocumentIds,
  resolveDefaultPlatformId,
  resolvePrefilledFee,
  resolvePreviousApplicationDocumentIds,
  resolveUniversityPreview,
} from "@/features/applications/cascade";
import {
  computeStudentFinanceTotals,
  formatCurrencyAmount,
  formatMinorUnitsToInput,
  getCurrencyDecimals,
  parseAmountToMinorUnits,
} from "@/features/applications/currency";
import type {
  ApplicationListItem,
  CascadeUniversityOption,
  CatalogPlatformOption,
} from "@/features/applications/types";

const SAMPLE_UNIVS: CascadeUniversityOption[] = [
  {
    id: "u-fr-master-cs",
    kind: "university",
    name: "Université Paris-Saclay",
    countryId: "c-fr",
    city: "Gif-sur-Yvette",
    websiteUrl: "https://www.universite-paris-saclay.fr",
    applicationUrl: null,
    offersDoctorate: true,
    howToApply: "Apply via Campus France",
    languageRequirement: "TCF B2",
    doctorateHowToApply: "Contact doctoral school",
    doctorateLanguageRequirement: "English C1",
    requiredDocuments: {
      licence: ["Baccalaureate"],
      master: ["Licence Diploma", "Transcripts"],
      doctorate: ["Research Proposal"],
    },
    isFree: false,
    defaultFeeAmount: 7500,
    feeCurrency: "EUR",
    levelIds: ["lv-master"],
    studyFieldIds: ["fld-cs"],
    programs: [
      {
        id: "p-ai",
        universityId: "u-fr-master-cs",
        name: "MSc AI",
        levelId: "lv-master",
        levelName: "Master",
        studyFieldId: "fld-cs",
        studyFieldName: "Computer Science",
        teachingLanguage: "English",
        isFree: false,
        feeAmount: 12500,
        feeCurrency: "TND",
      },
    ],
  },
  {
    id: "u-fr-platform",
    kind: "platform",
    name: "Campus France",
    countryId: "c-fr",
    city: null,
    websiteUrl: null,
    applicationUrl: null,
    offersDoctorate: false,
    howToApply: null,
    languageRequirement: null,
    doctorateHowToApply: null,
    doctorateLanguageRequirement: null,
    requiredDocuments: { licence: [], master: [], doctorate: [] },
    isFree: true,
    defaultFeeAmount: null,
    feeCurrency: null,
    levelIds: ["lv-master"],
    studyFieldIds: ["fld-cs"],
    programs: [],
  },
  {
    id: "u-de-doc",
    kind: "university",
    name: "TUM",
    countryId: "c-de",
    city: "Munich",
    websiteUrl: null,
    applicationUrl: null,
    offersDoctorate: true,
    howToApply: "Direct",
    languageRequirement: "TestDaF",
    doctorateHowToApply: "Supervisor first",
    doctorateLanguageRequirement: "English",
    requiredDocuments: { licence: [], master: [], doctorate: ["Proposal"] },
    isFree: true,
    defaultFeeAmount: null,
    feeCurrency: null,
    levelIds: ["lv-master"],
    studyFieldIds: ["fld-cs"],
    programs: [],
  },
];

const PLATFORMS: CatalogPlatformOption[] = [
  { id: "pl-cf", sourceKey: "platform::fr::campus-france", name: "Campus France", countryId: "c-fr", countryCode: "fr", websiteUrl: null, applicationUrl: null },
  { id: "pl-it", sourceKey: "platform::it::universitaly", name: "Universitaly", countryId: "c-it", countryCode: "it", websiteUrl: null, applicationUrl: null },
  { id: "pl-de", sourceKey: "platform::de::uni-assist", name: "uni-assist", countryId: "c-de", countryCode: "de", websiteUrl: null, applicationUrl: null },
];

describe("Module 8C: cascading filters, prefill, and currency minor units", () => {
  it("filters universities by country, level (including offersDoctorate), and study field while excluding platforms", () => {
    const frMasterCs = filterCascadeUniversities(SAMPLE_UNIVS, {
      countryId: "c-fr",
      levelId: "lv-master",
      levelCode: "master",
      studyFieldId: "fld-cs",
    });
    expect(frMasterCs.map((u) => u.id)).toEqual(["u-fr-master-cs"]);

    const deDoc = filterCascadeUniversities(SAMPLE_UNIVS, {
      countryId: "c-de",
      levelId: "lv-doc",
      levelCode: "doctorat",
      studyFieldId: "fld-cs",
    });
    expect(deDoc.map((u) => u.id)).toEqual(["u-de-doc"]);

    const frWrongField = filterCascadeUniversities(SAMPLE_UNIVS, {
      countryId: "c-fr",
      levelId: "lv-master",
      levelCode: "master",
      studyFieldId: "fld-med",
    });
    expect(frWrongField).toEqual([]);
  });

  it("prefills platforms for France/Italy, catalog fees, previews, and sent documents", () => {
    expect(resolveDefaultPlatformId(PLATFORMS, "fr")).toBe("pl-cf");
    expect(resolveDefaultPlatformId(PLATFORMS, "it")).toBe("pl-it");
    expect(resolveDefaultPlatformId(PLATFORMS, "de")).toBe("");

    const univ = SAMPLE_UNIVS[0];
    expect(resolvePrefilledFee(univ, undefined)).toEqual({ isFree: false, amount: 7500, currency: "EUR" });
    expect(resolvePrefilledFee(univ, univ.programs[0])).toEqual({ isFree: false, amount: 12500, currency: "TND" });

    expect(resolveUniversityPreview(univ, "master")?.requiredDocuments).toEqual(["Licence Diploma", "Transcripts"]);
    expect(resolveUniversityPreview(univ, "doctorat")?.howToApply).toBe("Contact doctoral school");

    expect(
      resolveAutoTickedDocumentIds([
        { documentTypeId: "d1", code: "passport", name: "Passport", alreadyHasStudentDoc: true },
        { documentTypeId: "d2", code: "cv", name: "CV", alreadyHasStudentDoc: false },
      ]),
    ).toEqual(["d1"]);

    const prevApps: ApplicationListItem[] = [
      {
        id: "app-old", studentId: "s1", universityId: "u1", universityName: "Old", countryId: "c-fr", countryCode: "fr",
        countryName: "France", websiteUrl: null, applicationUrl: null, programId: null, programName: null,
        platformId: null, platformName: null, appliedOn: "2026-12-01", isFree: true, expectedFeeAmount: null,
        expectedFeeCurrency: null, status: "submitted", note: null, fees: [],
        documents: [{ documentTypeId: "d1", documentCode: "passport", documentName: "Passport", sentOn: "2026-12-01" }],
      },
      {
        id: "app-new", studentId: "s1", universityId: "u2", universityName: "New", countryId: "c-fr", countryCode: "fr",
        countryName: "France", websiteUrl: null, applicationUrl: null, programId: null, programName: null,
        platformId: null, platformName: null, appliedOn: "2026-12-10", isFree: true, expectedFeeAmount: null,
        expectedFeeCurrency: null, status: "preparing", note: null, fees: [],
        documents: [
          { documentTypeId: "d1", documentCode: "passport", documentName: "Passport", sentOn: "2026-12-10" },
          { documentTypeId: "d2", documentCode: "cv", documentName: "CV", sentOn: "2026-12-10" },
        ],
      },
    ];
    expect(resolvePreviousApplicationDocumentIds(prevApps)).toEqual(["d1", "d2"]);
  });

  it("handles integer minor units with 2 decimals for EUR/CHF/RON and 3 decimals for TND, and computes per-currency balances", () => {
    expect(getCurrencyDecimals("EUR")).toBe(2);
    expect(getCurrencyDecimals("CHF")).toBe(2);
    expect(getCurrencyDecimals("RON")).toBe(2);
    expect(getCurrencyDecimals("TND")).toBe(3);

    expect(parseAmountToMinorUnits("12.500", "TND")).toBe(12500);
    expect(parseAmountToMinorUnits("12,5", "TND")).toBe(12500);
    expect(parseAmountToMinorUnits("12.3456", "TND")).toBeNull();
    expect(parseAmountToMinorUnits("75.50", "EUR")).toBe(7550);
    expect(parseAmountToMinorUnits("75.123", "EUR")).toBeNull();

    expect(formatMinorUnitsToInput(12500, "TND")).toBe("12.500");
    expect(formatMinorUnitsToInput(7550, "EUR")).toBe("75.50");
    expect(formatCurrencyAmount(12500, "TND", "en")).toContain("12.500");

    const totals = computeStudentFinanceTotals(
      [
        { amount: 7500, currency: "EUR" },
        { amount: 2500, currency: "EUR" },
        { amount: 12500, currency: "TND" },
      ],
      [
        { amount: 6000, currency: "EUR" },
        { amount: 12500, currency: "TND" },
      ],
    );
    expect(totals).toEqual([
      { currency: "EUR", totalPaid: 10000, totalReceived: 6000, balanceOwed: 4000 },
      { currency: "TND", totalPaid: 12500, totalReceived: 12500, balanceOwed: 0 },
    ]);
  });
});
