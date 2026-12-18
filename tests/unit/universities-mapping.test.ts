import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSourceKey,
  detectTeachingLanguages,
  parseImportPayload,
} from "@/features/universities/importer";
import {
  ALIAS_TO_FIELD_CODE,
  STUDY_FIELD_CATALOG,
} from "@/features/universities/study-field-catalog";

describe("Module 8B: study field taxonomy, mapping coverage, and importer helpers", () => {
  it("parses all 411 universities from supabase/data without schema problems", () => {
    const filePath = path.resolve(process.cwd(), "supabase/data/universities_tunisian_students.json");
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const { entries, problems } = parseImportPayload(raw);

    expect(entries.length).toBe(411);
    expect(problems).toEqual([]);
  });

  it("maps 100% of specialty labels to the normalized 37-field taxonomy", () => {
    const filePath = path.resolve(process.cwd(), "supabase/data/universities_tunisian_students.json");
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const { entries } = parseImportPayload(raw);

    const catalogCodes = new Set(STUDY_FIELD_CATALOG.map((f) => f.code));
    expect(STUDY_FIELD_CATALOG.length).toBe(37);
    for (const field of STUDY_FIELD_CATALOG) {
      expect(field.name_fr.trim().length).toBeGreaterThan(0);
      expect(field.name_en.trim().length).toBeGreaterThan(0);
      expect(field.name_ar.trim().length).toBeGreaterThan(0);
    }

    const distinctLabels = new Set<string>();
    const unmapped: string[] = [];
    for (const entry of entries) {
      for (const rawLabel of entry.specialties) {
        const label = rawLabel.trim();
        if (!label || distinctLabels.has(label)) continue;
        distinctLabels.add(label);
        const mapped = ALIAS_TO_FIELD_CODE.get(label);
        if (!mapped || !catalogCodes.has(mapped)) {
          unmapped.push(label);
        }
      }
    }

    expect(distinctLabels.size).toBeGreaterThanOrEqual(270);
    expect(unmapped).toEqual([]);
  });

  it("detects teaching languages accurately and excludes negated clauses", () => {
    expect(detectTeachingLanguages("IELTS 6.5 (English taught); no French required", null, "fr")).toEqual(["english"]);
    expect(detectTeachingLanguages("TestDaF 4x4 (German) or TOEFL 90 (English)", null, "de")).toEqual(["english", "german"]);
    expect(detectTeachingLanguages("Italian is not required for English tracks", null, "it")).toEqual(["english"]);
    expect(detectTeachingLanguages(null, null, "pt")).toEqual(["portuguese"]);
    expect(buildSourceKey(" Germany ", " Technical University of Munich ")).toBe(
      "Germany::Technical University of Munich",
    );
  });
});
