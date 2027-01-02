import { describe, expect, it } from "vitest";
import {
  filterCascadeUniversities,
  resolveDefaultPlatformId,
  resolvePrefilledFee,
  resolveUniversityPreview,
} from "@/features/applications/cascade";
import type { CascadeProgramOption, CascadeUniversityOption } from "@/features/applications/types";
import {
  buildStudentsQueryParams,
  parseStudentsSearchParams,
} from "@/features/students/search-filters";

const platforms = [
  { id: "plat-fr", sourceKey: "platform::fr::campus-france", name: "Campus France", countryId: "fr-id", countryCode: "fr", websiteUrl: null, applicationUrl: null },
  { id: "plat-it", sourceKey: "platform::it::universitaly", name: "Universitaly", countryId: "it-id", countryCode: "it", websiteUrl: null, applicationUrl: null },
];

const centre: CascadeUniversityOption = {
  id: "tc-1",
  kind: "training_center",
  name: "CFA Test",
  countryId: "fr-id",
  city: "Lyon",
  websiteUrl: null,
  applicationUrl: null,
  offersDoctorate: false,
  howToApply: "Should never show",
  languageRequirement: "B2",
  doctorateHowToApply: "Should never show",
  doctorateLanguageRequirement: null,
  requiredDocuments: { licence: ["BAC"], master: ["LIC"], doctorate: ["MST"] },
  studentVisa: "no",
  acceptsNonEu: "yes",
  visaNotes: "Apprenticeship only",
  isFree: false,
  defaultFeeAmount: 5000,
  feeCurrency: "EUR",
  levelIds: ["pro-id"],
  studyFieldIds: ["fld-1"],
  programs: [],
};

const univ: CascadeUniversityOption = {
  ...centre,
  id: "u-1",
  kind: "university",
  name: "Univ Lyon",
  levelIds: ["lic-id"],
};

const prog: CascadeProgramOption = {
  id: "p-1",
  universityId: "tc-1",
  name: "CAP Cuisine",
  levelId: "pro-id",
  levelName: "Formation pro",
  studyFieldId: "fld-1",
  studyFieldName: "Cuisine",
  teachingLanguage: "French",
  tuitionText: "CHF 3600/year",
  isFree: false,
  feeAmount: 360000,
  feeCurrency: "CHF",
};

describe("Module 20C: training centre cascade & filter rules", () => {
  it("never resolves platform, preview, or fee prefill for training centres", () => {
    expect(resolveDefaultPlatformId(platforms, "fr", "training_center")).toBe("");
    expect(resolveDefaultPlatformId(platforms, "it", "training_center")).toBe("");
    expect(resolveDefaultPlatformId(platforms, "fr", "university")).toBe("plat-fr");
    expect(resolveUniversityPreview(centre, "licence")).toBeNull();
    expect(resolveUniversityPreview(centre, "master")).toBeNull();
    expect(resolveUniversityPreview(centre, "doctorat")).toBeNull();
    expect(resolveUniversityPreview(univ, "licence")?.requiredDocuments).toEqual(["BAC"]);
    expect(resolvePrefilledFee(centre, prog)).toEqual({ isFree: true, amount: null, currency: null });
    expect(resolvePrefilledFee(univ, prog)).toEqual({ isFree: false, amount: 360000, currency: "CHF" });
  });

  it("filters universities and training centres strictly apart", () => {
    const pool = [univ, centre];
    expect(filterCascadeUniversities(pool, { countryId: "fr-id", levelId: "lic-id", levelCode: "licence", studyFieldId: "fld-1", targetType: "university" }).map((x) => x.id)).toEqual(["u-1"]);
    expect(filterCascadeUniversities(pool, { countryId: "fr-id", levelId: "", levelCode: "", studyFieldId: "fld-1", targetType: "training_center" }).map((x) => x.id)).toEqual(["tc-1"]);
  });

  it("parses and serializes studyPath URL filter safely", () => {
    expect(parseStudentsSearchParams({ studyPath: "training_center" }).studyPath).toBe("training_center");
    expect(parseStudentsSearchParams({ studyPath: "both" }).studyPath).toBe("both");
    expect(parseStudentsSearchParams({ studyPath: "bogus" }).studyPath).toBeUndefined();
    expect(buildStudentsQueryParams({ studyPath: "both" }).toString()).toBe("studyPath=both");
  });
});
