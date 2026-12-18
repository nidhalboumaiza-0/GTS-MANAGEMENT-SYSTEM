import type { ScholarshipCatalogItem } from "./types";

export interface StudentScholarshipFilterInput {
  scholarships: ReadonlyArray<ScholarshipCatalogItem>;
  studentCountryId: string;
  studentLevelCode: string;
  studentDesiredFieldId: string | null;
  includeInactive?: boolean;
  includeAllCountries?: boolean;
}

function matchesStudentLevel(
  scholarshipLevels: ReadonlyArray<string>,
  studentLevelCode: string,
): boolean {
  if (scholarshipLevels.length === 0) return true;
  const level = studentLevelCode.trim().toLowerCase();
  if (scholarshipLevels.includes(level)) return true;
  if (level === "ingenieur" && scholarshipLevels.includes("master")) return true;
  return false;
}

function matchesDesiredField(
  scholarship: Pick<ScholarshipCatalogItem, "isAllFields" | "studyFieldIds">,
  desiredFieldId: string | null,
): boolean {
  if (!desiredFieldId) return true;
  if (scholarship.isAllFields || scholarship.studyFieldIds.length === 0) return true;
  return scholarship.studyFieldIds.includes(desiredFieldId);
}

/**
 * Filter scholarships for a student's profile.
 * Tunisian MESRS scholarships are always kept visible regardless of destination/level/field filters.
 */
export function filterScholarshipsForStudent(
  opts: StudentScholarshipFilterInput,
): ScholarshipCatalogItem[] {
  return opts.scholarships.filter((s) => {
    if (!opts.includeInactive && !s.isActive) return false;
    if (s.isMesrs) return true;
    if (!opts.includeAllCountries && s.countryId && s.countryId !== opts.studentCountryId) {
      return false;
    }
    if (!matchesStudentLevel(s.levels, opts.studentLevelCode)) return false;
    return matchesDesiredField(s, opts.studentDesiredFieldId);
  });
}
