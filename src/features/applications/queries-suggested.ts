import "server-only";
import type { StaffSession } from "@/lib/auth";
import { APPLICATION_UNIVERSITY_KINDS, TRAINING_CENTER_KIND } from "@/features/universities";
import { fetchAllPaged } from "./queries-helpers";
import type { SuggestedUniversityItem } from "./types";

export interface RefLookups {
  countryById: Map<string, { id: string; code: string; name: string }>;
  levelCodeById: Map<string, string>;
}

export async function buildSuggestedUniversities(
  supabase: StaffSession["supabase"],
  studentMeta: { countryId: string; levelId: string; desiredStudyFieldId: string | null },
  refs: RefLookups,
  appliedUnivIds: Set<string>,
): Promise<SuggestedUniversityItem[]> {
  const levelCode = refs.levelCodeById.get(studentMeta.levelId) ?? "";
  const { data: univs } = await supabase
    .from("universities")
    .select("id, name, city, country_id, offers_doctorate, teaching_languages")
    .eq("country_id", studentMeta.countryId)
    .eq("is_active", true)
    .in("kind", [...APPLICATION_UNIVERSITY_KINDS]);

  if (!univs || univs.length === 0) return [];
  const uIds = univs.map((u) => u.id);

  const [levelRows, fieldRows, appRows] = await Promise.all([
    fetchAllPaged((from, to) => supabase.from("university_levels").select("university_id").eq("level_id", studentMeta.levelId).in("university_id", uIds).range(from, to)),
    studentMeta.desiredStudyFieldId
      ? fetchAllPaged((from, to) => supabase.from("university_study_fields").select("university_id").eq("study_field_id", studentMeta.desiredStudyFieldId!).in("university_id", uIds).range(from, to))
      : Promise.resolve([]),
    fetchAllPaged((from, to) => supabase.from("applications").select("university_id").in("university_id", uIds).range(from, to)),
  ]);

  const levelSet = new Set(levelRows.map((r) => r.university_id));
  const fieldSet = new Set(fieldRows.map((r) => r.university_id));
  const usageCounts = new Map<string, number>();
  for (const r of appRows) usageCounts.set(r.university_id, (usageCounts.get(r.university_id) ?? 0) + 1);

  return univs
    .filter((u) => {
      if (appliedUnivIds.has(u.id) || /^Inline E2E Univ \d+$/i.test(u.name)) return false;
      const matchesLevel = levelSet.has(u.id) || (levelCode === "doctorat" && u.offers_doctorate);
      const matchesField = !studentMeta.desiredStudyFieldId || fieldSet.has(u.id);
      return matchesLevel && matchesField;
    })
    .map((u) => {
      const c = refs.countryById.get(u.country_id);
      return {
        id: u.id, name: u.name, city: u.city, countryCode: c?.code ?? "", countryName: c?.name ?? "",
        teachingLanguages: u.teaching_languages, agencyApplicationCount: usageCounts.get(u.id) ?? 0,
        alreadyApplied: false,
      };
    })
    .sort((a, b) => (b.agencyApplicationCount !== a.agencyApplicationCount ? b.agencyApplicationCount - a.agencyApplicationCount : a.name.localeCompare(b.name)))
    .slice(0, 8);
}

function sortAndCapCentres(items: SuggestedUniversityItem[]): SuggestedUniversityItem[] {
  return items
    .sort((a, b) => {
      const aRank = a.studentVisa === "yes" ? 0 : 1;
      const bRank = b.studentVisa === "yes" ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
      if (b.agencyApplicationCount !== a.agencyApplicationCount) return b.agencyApplicationCount - a.agencyApplicationCount;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 8);
}

/** Max 8 training centres: same country, same domain, NEVER visa 'no'; visa 'yes' first, then agency usage, then name. */
export async function buildSuggestedTrainingCentres(
  supabase: StaffSession["supabase"],
  studentMeta: { countryId: string; desiredStudyFieldId: string | null },
  refs: RefLookups,
  appliedUnivIds: Set<string>,
): Promise<SuggestedUniversityItem[]> {
  const { data: centres } = await supabase
    .from("universities")
    .select("id, name, city, country_id, teaching_languages")
    .eq("country_id", studentMeta.countryId).eq("is_active", true).eq("kind", TRAINING_CENTER_KIND);
  if (!centres || centres.length === 0) return [];
  const cIds = centres.map((c) => c.id);
  const sbLoose = supabase as unknown as {
    from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: Array<{ university_id: string; student_visa: string }> | null }> } };
  };
  const [fieldRows, appRows, detailsRes] = await Promise.all([
    studentMeta.desiredStudyFieldId ? fetchAllPaged((from, to) => supabase.from("university_study_fields").select("university_id").eq("study_field_id", studentMeta.desiredStudyFieldId!).in("university_id", cIds).range(from, to)) : Promise.resolve([]),
    fetchAllPaged((from, to) => supabase.from("applications").select("university_id").in("university_id", cIds).range(from, to)),
    sbLoose.from("training_center_details").select("university_id, student_visa").in("university_id", cIds),
  ]);
  const fieldSet = new Set(fieldRows.map((r) => r.university_id));
  const usageCounts = new Map<string, number>();
  for (const r of appRows) usageCounts.set(r.university_id, (usageCounts.get(r.university_id) ?? 0) + 1);
  const visaMap = new Map((detailsRes.data ?? []).map((d) => [d.university_id, d.student_visa]));

  const mapped = centres
    .filter((c) => !appliedUnivIds.has(c.id) && (visaMap.get(c.id) ?? "unclear") !== "no" && (!studentMeta.desiredStudyFieldId || fieldSet.has(c.id)))
    .map((c): SuggestedUniversityItem => {
      const country = refs.countryById.get(c.country_id);
      return {
        id: c.id, kind: "training_center", name: c.name, city: c.city,
        countryCode: country?.code ?? "", countryName: country?.name ?? "",
        teachingLanguages: c.teaching_languages, agencyApplicationCount: usageCounts.get(c.id) ?? 0,
        alreadyApplied: false, studentVisa: visaMap.get(c.id) === "yes" ? "yes" : "unclear",
      };
    });
  return sortAndCapCentres(mapped);
}
