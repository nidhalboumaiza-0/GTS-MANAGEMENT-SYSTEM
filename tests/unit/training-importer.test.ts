import { describe, expect, it } from "vitest";
import { mapTrainingDomainLabel, TRAINING_DOMAIN_TO_FIELD_CODE } from "@/features/universities/training-domain-map";
import {
  assignProgrammeSourceKeys,
  buildTrainingCenterSourceKey,
  detectCentreTeachingLanguages,
  detectLanguagesFromText,
  normalizeAgeLimit,
  normalizeOwnership,
  normalizeTriState,
  normalizeWebsiteHost,
  parseIntakeMonths,
  parseTrainingImportPayload,
} from "@/features/universities/training-parsers";
import {
  buildCentreDbPayload,
  buildProgrammeDbPayload,
} from "@/features/universities/training-importer-persist";

describe("Module 20A: training domain map", () => {
  it("maps every documented source label case-insensitively", () => {
    const entries = Object.entries(TRAINING_DOMAIN_TO_FIELD_CODE);
    expect(entries.length).toBeGreaterThanOrEqual(45);
    for (const [label, expectedCode] of entries) {
      expect(mapTrainingDomainLabel(label)).toBe(expectedCode);
      expect(mapTrainingDomainLabel(label.toUpperCase())).toBe(expectedCode);
      expect(mapTrainingDomainLabel(`  ${label}  `)).toBe(expectedCode);
    }
  });

  it("returns null for unmapped labels instead of guessing", () => {
    expect(mapTrainingDomainLabel("Unknown Quantum Plumbing")).toBeNull();
    expect(mapTrainingDomainLabel("")).toBeNull();
  });
});

describe("Module 20A: training centre parser irregularities", () => {
  it("handles boolean/unclear tri-state values for non-EU and visa", () => {
    expect(normalizeTriState(true)).toBe("yes");
    expect(normalizeTriState(false)).toBe("no");
    expect(normalizeTriState("unclear")).toBe("unclear");
    expect(normalizeTriState(null)).toBe("unclear");
    expect(normalizeTriState(undefined)).toBe("unclear");
  });

  it("normalizes ownership hyphen/underscore variants", () => {
    expect(normalizeOwnership("public")).toBe("public");
    expect(normalizeOwnership("private")).toBe("private");
    expect(normalizeOwnership("public-private")).toBe("public_private");
    expect(normalizeOwnership("public_private")).toBe("public_private");
    expect(normalizeOwnership("other")).toBeNull();
  });

  it("parses mixed month names and integers into sorted 1..12 numbers", () => {
    expect(parseIntakeMonths(["September", 8, "February", "8", 9, 13, 0, "invalid"])).toEqual([2, 8, 9]);
    expect(parseIntakeMonths([])).toBeNull();
    expect(parseIntakeMonths(null)).toBeNull();
  });

  it("normalizes age_limits from null, number, or string", () => {
    expect(normalizeAgeLimit(null)).toBeNull();
    expect(normalizeAgeLimit(15)).toBe("15");
    expect(normalizeAgeLimit("18-25 years")).toBe("18-25 years");
  });

  it("detects teaching languages strictly from programme text without guessing from country", () => {
    expect(detectLanguagesFromText("Spanish and Catalan")).toEqual(["spanish"]);
    expect(detectLanguagesFromText("English (French classes in year 1)")).toEqual(["french", "english"]);
    expect(detectLanguagesFromText(null)).toEqual([]);
    expect(detectCentreTeachingLanguages([{ teachingLanguageText: null }])).toEqual([]);
    expect(detectCentreTeachingLanguages([
      { teachingLanguageText: "Spanish and Catalan" },
      { teachingLanguageText: "English" },
    ])).toEqual(["english", "spanish"]);
  });

  it("builds unique stable source keys with suffix when programmes repeat inside a centre", () => {
    expect(buildTrainingCenterSourceKey("fr", "École Test")).toBe("training::FR::École Test");
    const progs = assignProgrammeSourceKeys([
      { name: "BTS SIO", level: "BTS (Bac+2)" },
      { name: "BTS SIO", level: "BTS (Bac+2)" },
      { name: "BTS SIO", level: "Bachelor (Bac+3)" },
    ]);
    expect(progs.map((p) => p.sourceKey)).toEqual([
      "bts-sio::bts-bac-2",
      "bts-sio::bts-bac-2-2",
      "bts-sio::bachelor-bac-3",
    ]);
  });

  it("normalizes website hosts for matching related universities", () => {
    expect(normalizeWebsiteHost("https://www.ips.pt/")).toBe("ips.pt");
    expect(normalizeWebsiteHost("http://ipportalegre.pt/en")).toBe("ipportalegre.pt");
    expect(normalizeWebsiteHost(null)).toBeNull();
  });

  it("parses object payload with language_level_required fallback, float duration, and null tuition", () => {
    const parsed = parseTrainingImportPayload({
      centres: [
        {
          country: "FR",
          name: "Institut Démo",
          type: "public-private",
          accepts_non_eu_students: false,
          visa: { student_visa_possible: "unclear", visa_type: null, visa_notes: null },
          admission_requirements: {
            minimum_diploma: "Bac",
            entrance_exam_or_interview: true,
            language_level_required: "B2 French",
            age_limits: 18,
          },
          domains: ["Culinary arts and pastry"],
          sources: ["https://example.org"],
          last_checked: "2026-12-18",
          programmes: [
            {
              name: "Short Pastry Course",
              level: "Certificate",
              domain: "Culinary arts and pastry",
              duration_months: 1.5,
              eqf_level: 4,
              apprenticeship: false,
              intake_months: ["September", 2],
              language_of_teaching: "French",
              tuition_fee_per_year: null,
            },
            {
              name: "Paid Chef Track",
              level: "Diploma",
              domain: "Culinary arts and pastry",
              duration_months: 12,
              tuition_fee_per_year: "EUR 12500/year",
            },
          ],
        },
      ],
    });

    expect(parsed.problems).toEqual([]);
    expect(parsed.centres).toHaveLength(1);
    const c = parsed.centres[0];
    expect(c.countryCode).toBe("fr");
    expect(c.ownership).toBe("public_private");
    expect(c.acceptsNonEu).toBe("no");
    expect(c.acceptsTunisian).toBe(false);
    expect(c.studentVisa).toBe("unclear");
    expect(c.entranceSelection).toBe("yes");
    expect(c.languageLevel).toBe("B2 French");
    expect(c.ageRequirement).toBe("18");
    expect(c.teachingLanguages).toEqual(["french"]);
    expect(c.programmes[0].durationMonths).toBe(1.5);
    expect(c.programmes[0].intakeMonths).toEqual([2, 9]);
    expect(c.programmes[0].tuitionText).toBeNull();
    expect(c.programmes[1].tuitionText).toBe("EUR 12500/year");

    // Null or non-null tuition MUST NEVER leak into fee_amount / fee_currency / default_fee_amount.
    const centreDb = buildCentreDbPayload(c, "country-uuid", "test.json");
    expect(centreDb.default_fee_amount).toBeNull();
    expect(centreDb.fee_currency).toBeNull();

    const p0Db = buildProgrammeDbPayload(c.programmes[0], "u-uuid", "l-uuid", "f-uuid");
    expect(p0Db.tuition_text).toBeNull();
    expect(p0Db.fee_amount).toBeNull();
    expect(p0Db.fee_currency).toBeNull();

    const p1Db = buildProgrammeDbPayload(c.programmes[1], "u-uuid", "l-uuid", "f-uuid");
    expect(p1Db.tuition_text).toBe("EUR 12500/year");
    expect(p1Db.fee_amount).toBeNull();
    expect(p1Db.fee_currency).toBeNull();
  });

  it("rejects non-object payloads without centes array", () => {
    const res = parseTrainingImportPayload([]);
    expect(res.centres).toEqual([]);
    expect(res.problems).toHaveLength(1);
  });
});
