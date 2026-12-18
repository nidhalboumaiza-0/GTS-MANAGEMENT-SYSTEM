import { describe, expect, it } from "vitest";
import {
  buildStudentsHref,
  hasAdvancedFilters,
  hasAnyActiveFilter,
  parseStudentsSearchParams,
} from "@/features/students/search-filters";
import {
  normalizeStudentPhoneDigits,
  normalizeStudentSearchText,
} from "@/features/students/search-normalize";

describe("Module 9: normalization and URL filter helpers", () => {
  it("normalizes Latin accents and case", () => {
    expect(normalizeStudentSearchText("Seïf")).toBe("seif");
    expect(normalizeStudentSearchText("  Élodie   Bénard-Müller  ")).toBe("elodie benard-muller");
    expect(normalizeStudentSearchText("François-Régis")).toBe("francois-regis");
  });

  it("normalizes Arabic alef, ta marbuta, alif maqsura, tashkeel, and tatweel", () => {
    expect(normalizeStudentSearchText("سَيْفُ الدِّينِ")).toBe("سيف الدين");
    expect(normalizeStudentSearchText("أَحْمَد إِبْرَاهِيم آدَم ٱلْعَلِي")).toBe("احمد ابراهيم ادم العلي");
    expect(normalizeStudentSearchText("سَلْوَى وَفَاطِمَة")).toBe("سلوي وفاطمه");
    expect(normalizeStudentSearchText("محمــــد")).toBe("محمد");
  });

  it("normalizes phone numbers to digits only", () => {
    expect(normalizeStudentPhoneDigits("+216 22-334 455")).toBe("21622334455");
    expect(normalizeStudentPhoneDigits("00 216 (29) 88.77.66")).toBe("0021629887766");
  });

  it("parses and rebuilds shareable URL query params accurately", () => {
    const parsed = parseStudentsSearchParams({
      tab: "mine",
      country: "CH",
      year: "2027",
      month: "1",
      level: "Master",
      owed: "1",
      hasVisa: "yes",
      visaStatus: "open",
      hasScholarship: "no",
      q: "Seïf",
      page: "2",
    });

    expect(parsed).toEqual({
      tab: "mine",
      countryCode: "ch",
      year: 2027,
      month: 1,
      levelCode: "master",
      status: undefined,
      assignedTo: undefined,
      universityId: undefined,
      fieldId: undefined,
      appStatus: undefined,
      owedOnly: true,
      hasVisa: "yes",
      visaStatus: "open",
      hasScholarship: "no",
      q: "Seïf",
      page: 2,
    });
    expect(hasAdvancedFilters(parsed)).toBe(true);
    expect(hasAnyActiveFilter(parsed)).toBe(true);

    const href = buildStudentsHref(parsed);
    expect(href).toContain("/students?");
    expect(href).toContain("country=ch");
    expect(href).toContain("year=2027");
    expect(href).toContain("month=1");
    expect(href).toContain("level=master");
    expect(href).toContain("owed=1");
    expect(href).toContain("page=2");

    const reset = parseStudentsSearchParams({ country: "fr", month: "19", page: "0" });
    expect(reset.month).toBeUndefined();
    expect(reset.page).toBe(1);
    expect(hasAdvancedFilters(reset)).toBe(false);
    expect(hasAnyActiveFilter(reset)).toBe(true);
    expect(hasAnyActiveFilter(parseStudentsSearchParams({ tab: "mine" }))).toBe(false);
  });
});
