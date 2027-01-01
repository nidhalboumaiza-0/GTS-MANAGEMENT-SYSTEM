import { describe, expect, it } from "vitest";
import {
  formatIntakeMonthsList,
  getTriStatePresentation,
  normalizeTuitionText,
  parseTrainingFilters,
  safeExternalHref,
  serializeTrainingFilters,
} from "@/features/training-centres/helpers";

describe("Module 20B: training centres display & URL helpers", () => {
  it("keeps three-state visa and non-EU statuses strictly distinct", () => {
    expect(getTriStatePresentation("yes")).toEqual({ tone: "success", labelKey: "yes" });
    expect(getTriStatePresentation("unclear")).toEqual({ tone: "warning", labelKey: "unclear" });
    expect(getTriStatePresentation("no")).toEqual({ tone: "danger", labelKey: "no" });
    expect(getTriStatePresentation("unclear").tone).not.toBe("success");
  });

  it("never turns null or blank tuition into free/0", () => {
    expect(normalizeTuitionText(null)).toBeNull();
    expect(normalizeTuitionText("")).toBeNull();
    expect(normalizeTuitionText("   ")).toBeNull();
    expect(normalizeTuitionText("CHF 7200/year")).toBe("CHF 7200/year");
  });

  it("allows only http and https external URLs", () => {
    expect(safeExternalHref("https://www.ips.pt")).toBe("https://www.ips.pt/");
    expect(safeExternalHref("http://example.org/path")).toBe("http://example.org/path");
    expect(safeExternalHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("data:text/html,hi")).toBeNull();
    expect(safeExternalHref("not-a-url")).toBeNull();
    expect(safeExternalHref(null)).toBeNull();
  });

  it("round-trips all country filters and page to and from URL query string", () => {
    const parsed = parseTrainingFilters(
      {
        domain: "culinary_arts",
        loc: "Paris",
        lang: "french",
        visa: "yes",
        nonEu: "unclear",
        type: "private",
        apprenticeship: "yes",
        q: "chef",
        inactive: "1",
        page: "2",
      },
      "FR",
    );
    expect(parsed).toEqual({
      countryCode: "fr",
      fieldCode: "culinary_arts",
      cityOrRegion: "Paris",
      teachingLang: "french",
      studentVisa: "yes",
      acceptsNonEu: "unclear",
      ownership: "private",
      apprenticeship: "yes",
      q: "chef",
      showInactive: true,
      page: 2,
    });
    const qs = serializeTrainingFilters(parsed);
    expect(qs).toBe("?domain=culinary_arts&loc=Paris&lang=french&visa=yes&nonEu=unclear&type=private&apprenticeship=yes&q=chef&inactive=1&page=2");
    expect(parseTrainingFilters({ page: "-5" }, "de").page).toBe(1);
    expect(serializeTrainingFilters({ page: 1 })).toBe("");
  });

  it("formats intake months in sorted order", () => {
    const list = formatIntakeMonthsList([9, 2], "fr");
    expect(list).toHaveLength(2);
    expect(list[0].toLowerCase()).toContain("f");
    expect(list[1].toLowerCase()).toContain("s");
    expect(formatIntakeMonthsList(null, "en")).toEqual([]);
  });
});
