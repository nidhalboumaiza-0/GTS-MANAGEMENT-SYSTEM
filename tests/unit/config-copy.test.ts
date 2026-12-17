import { describe, expect, it } from "vitest";
import { computeCopyPreview } from "../../src/features/config/requirement-copy";
import { getIsoCountryCatalog } from "../../src/features/config/iso-countries";
import type {
  ConfigCountry,
  ConfigDocumentType,
  ConfigLevel,
  ConfigRequirement,
} from "../../src/features/config/types";

describe("ISO country catalog", () => {
  it("contains agency and Tunisian codes with prefilled fr, en, ar names and excludes aggregate regions", () => {
    const catalog = getIsoCountryCatalog();
    const byCode = new Map(catalog.map((c) => [c.code, c]));

    expect(byCode.get("de")).toMatchObject({ code: "de", nameFr: "Allemagne", nameEn: "Germany" });
    expect(byCode.get("pt")).toMatchObject({ code: "pt", nameFr: "Portugal", nameEn: "Portugal" });
    expect(byCode.get("tn")).toMatchObject({ code: "tn", nameFr: "Tunisie", nameEn: "Tunisia" });
    expect(byCode.get("tn")?.nameAr.length).toBeGreaterThan(0);
    expect(byCode.has("eu")).toBe(false);
  });
});

const SAMPLE_COUNTRIES: ConfigCountry[] = [
  { id: "c-it", code: "it", nameFr: "Italie", nameEn: "Italy", nameAr: "إيطاليا", isActive: true, sortOrder: 1 },
  { id: "c-ro", code: "ro", nameFr: "Roumanie", nameEn: "Romania", nameAr: "رومانيا", isActive: true, sortOrder: 2 },
];

const SAMPLE_LEVELS: ConfigLevel[] = [
  { id: "l-lic", code: "licence", nameFr: "Licence", nameEn: "Bachelor", nameAr: "إجازة", isActive: true, sortOrder: 1 },
  { id: "l-mas", code: "master", nameFr: "Master", nameEn: "Master", nameAr: "ماجستير", isActive: true, sortOrder: 2 },
];

const SAMPLE_DOCS: ConfigDocumentType[] = [
  { id: "d-pass", code: "passport", nameFr: "Passeport", nameEn: "Passport", nameAr: "جواز", isActive: true, sortOrder: 1 },
  { id: "d-bac", code: "baccalaureate", nameFr: "Bac", nameEn: "Bac", nameAr: "بكالوريا", isActive: true, sortOrder: 2 },
  { id: "d-lic", code: "licence_diploma", nameFr: "Licence", nameEn: "Bachelor", nameAr: "إجازة", isActive: true, sortOrder: 3 },
];

const SAMPLE_REQS: ConfigRequirement[] = [
  { id: "r1", countryId: "c-it", levelId: "l-lic", documentTypeId: "d-pass", needsTranslation: true },
  { id: "r2", countryId: "c-it", levelId: "l-mas", documentTypeId: "d-lic", needsTranslation: true },
  { id: "r3", countryId: "c-ro", levelId: "l-lic", documentTypeId: "d-pass", needsTranslation: false },
  { id: "r4", countryId: "c-ro", levelId: "l-lic", documentTypeId: "d-bac", needsTranslation: false },
];

describe("computeCopyPreview", () => {
  it("computes added, removed, translation diffs and open files count for whole-country replace", () => {
    const previews = computeCopyPreview({
      sourceCountryId: "c-it",
      sourceLevelId: null,
      mode: "replace",
      targets: [{ countryId: "c-ro", levelId: null }],
      countries: SAMPLE_COUNTRIES,
      levels: SAMPLE_LEVELS,
      documentTypes: SAMPLE_DOCS,
      requirements: SAMPLE_REQS,
      openCountsByPair: { "c-ro:l-lic": 3, "c-ro:l-mas": 1 },
    });

    expect(previews).toHaveLength(2);
    expect(previews[0].added).toHaveLength(0);
    expect(previews[0].removed.map((r) => r.documentType.id)).toEqual(["d-bac"]);
    expect(previews[0].translationChanges[0]).toMatchObject({
      previousNeedsTranslation: false,
      needsTranslation: true,
    });
    expect(previews[0].openStudentsCount).toBe(3);

    expect(previews[1].added.map((a) => a.documentType.id)).toEqual(["d-lic"]);
    expect(previews[1].openStudentsCount).toBe(1);
  });

  it("keeps existing target docs and settings in add mode", () => {
    const previews = computeCopyPreview({
      sourceCountryId: "c-it",
      sourceLevelId: "l-lic",
      mode: "add",
      targets: [{ countryId: "c-ro", levelId: "l-lic" }],
      countries: SAMPLE_COUNTRIES,
      levels: SAMPLE_LEVELS,
      documentTypes: SAMPLE_DOCS,
      requirements: SAMPLE_REQS,
      openCountsByPair: {},
    });

    expect(previews).toHaveLength(1);
    expect(previews[0].hasChanges).toBe(false);
    expect(previews[0].removed).toHaveLength(0);
    expect(previews[0].translationChanges).toHaveLength(0);
  });
});
