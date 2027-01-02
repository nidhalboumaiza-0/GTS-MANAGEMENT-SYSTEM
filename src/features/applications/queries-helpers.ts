import "server-only";
import type { AppLocale } from "@/i18n/routing";
import type { StaffSession } from "@/lib/auth";
import { APPLICATION_UNIVERSITY_KINDS, TRAINING_CENTER_KIND } from "@/features/universities";
import type {
  CascadeProgramOption,
  CascadeUniversityOption,
  CatalogPlatformOption,
} from "./types";

export function getTodayInTunis(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function localeNameCol(locale: AppLocale): "name_fr" | "name_en" | "name_ar" {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}

export async function fetchAllPaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await fetchPage(from, from + 999);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

export function parseRequiredDocsJson(raw: unknown): {
  licence: string[];
  master: string[];
  doctorate: string[];
} {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const toList = (val: unknown) => (Array.isArray(val) ? val.filter((x): x is string => typeof x === "string") : []);
  return { licence: toList(obj.licence), master: toList(obj.master), doctorate: toList(obj.doctorate) };
}

function groupIdsByUniv(rows: Array<{ university_id: string }>, pick: (r: never) => string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const r of rows) {
    const arr = map.get(r.university_id) ?? [];
    arr.push(pick(r as never));
    map.set(r.university_id, arr);
  }
  return map;
}

function groupProgramsByUniv(
  programs: Array<{
    id: string; university_id: string; name: string; level_id: string | null; study_field_id: string | null;
    teaching_language: string | null; is_free: boolean; fee_amount: number | null; fee_currency: string | null;
    diploma_name?: string | null; duration_months?: number | null; intake_months?: number[] | null;
    tuition_text?: string | null; is_apprenticeship?: boolean | null;
  }>,
  levelNames: Map<string, string>,
  fieldNames: Map<string, string>,
): Map<string, CascadeProgramOption[]> {
  const map = new Map<string, CascadeProgramOption[]>();
  for (const p of programs) {
    const arr = map.get(p.university_id) ?? [];
    arr.push({
      id: p.id, universityId: p.university_id, name: p.name, levelId: p.level_id,
      levelName: p.level_id ? (levelNames.get(p.level_id) ?? null) : null,
      studyFieldId: p.study_field_id,
      studyFieldName: p.study_field_id ? (fieldNames.get(p.study_field_id) ?? null) : null,
      teachingLanguage: p.teaching_language,
      diplomaName: p.diploma_name ?? null,
      durationMonths: p.duration_months ?? null,
      intakeMonths: p.intake_months ?? null,
      tuitionText: p.tuition_text ?? null,
      isApprenticeship: p.is_apprenticeship ?? null,
      isFree: p.is_free, feeAmount: p.fee_amount, feeCurrency: p.fee_currency,
    });
    map.set(p.university_id, arr);
  }
  return map;
}

type TcDetailMini = { university_id: string; student_visa: string; accepts_non_eu: string; visa_notes: string | null };

export async function fetchCascadeCountryCatalog(
  supabase: StaffSession["supabase"],
  countryId: string,
  levelNames: Map<string, string>,
  fieldNames: Map<string, string>,
  targetType: "university" | "training_center" = "university",
): Promise<CascadeUniversityOption[]> {
  const baseQuery = supabase
    .from("universities")
    .select("id, kind, name, country_id, city, website_url, application_url, offers_doctorate, how_to_apply, language_requirement, doctorate_how_to_apply, doctorate_language_requirement, required_documents, is_free, default_fee_amount, fee_currency")
    .eq("country_id", countryId).eq("is_active", true);
  const { data: rows } = await (targetType === "training_center"
    ? baseQuery.eq("kind", TRAINING_CENTER_KIND)
    : baseQuery.in("kind", [...APPLICATION_UNIVERSITY_KINDS])
  ).order("name", { ascending: true });
  if (!rows || rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const progCols = targetType === "training_center"
    ? "id, university_id, name, level_id, study_field_id, teaching_language, is_free, fee_amount, fee_currency, diploma_name, duration_months, intake_months, tuition_text, is_apprenticeship"
    : "id, university_id, name, level_id, study_field_id, teaching_language, is_free, fee_amount, fee_currency";

  const sbLoose = supabase as unknown as {
    from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: TcDetailMini[] | null }> } };
  };

  const [levelsLinks, fieldsLinks, programsRows, tcDetailsRes] = await Promise.all([
    fetchAllPaged((from, to) => supabase.from("university_levels").select("university_id, level_id").in("university_id", ids).range(from, to)),
    fetchAllPaged((from, to) => supabase.from("university_study_fields").select("university_id, study_field_id").in("university_id", ids).range(from, to)),
    fetchAllPaged((from, to) => supabase.from("university_programs").select(progCols as "id").in("university_id", ids).eq("is_active", true).order("name", { ascending: true }).range(from, to)),
    targetType === "training_center"
      ? sbLoose.from("training_center_details").select("university_id, student_visa, accepts_non_eu, visa_notes").in("university_id", ids)
      : Promise.resolve({ data: [] as TcDetailMini[] }),
  ]);

  const levelsByUniv = groupIdsByUniv(levelsLinks, (r: { level_id: string }) => r.level_id);
  const fieldsByUniv = groupIdsByUniv(fieldsLinks, (r: { study_field_id: string }) => r.study_field_id);
  const programsByUniv = groupProgramsByUniv(programsRows as unknown as Parameters<typeof groupProgramsByUniv>[0], levelNames, fieldNames);
  const tcDetailById = new Map((tcDetailsRes.data ?? []).map((d) => [d.university_id, d]));

  return rows.map((u) => {
    const tc = tcDetailById.get(u.id);
    const toTri = (v?: string): "yes" | "no" | "unclear" => (v === "yes" || v === "no" ? v : "unclear");
    return {
      id: u.id, kind: u.kind as CascadeUniversityOption["kind"], name: u.name, countryId: u.country_id, city: u.city,
      websiteUrl: u.website_url, applicationUrl: u.application_url, offersDoctorate: u.offers_doctorate,
      howToApply: u.how_to_apply, languageRequirement: u.language_requirement,
      doctorateHowToApply: u.doctorate_how_to_apply, doctorateLanguageRequirement: u.doctorate_language_requirement,
      requiredDocuments: parseRequiredDocsJson(u.required_documents),
      ...(tc ? { studentVisa: toTri(tc.student_visa), acceptsNonEu: toTri(tc.accepts_non_eu), visaNotes: tc.visa_notes } : {}),
      isFree: u.is_free, defaultFeeAmount: u.default_fee_amount, feeCurrency: u.fee_currency,
      levelIds: levelsByUniv.get(u.id) ?? [], studyFieldIds: fieldsByUniv.get(u.id) ?? [], programs: programsByUniv.get(u.id) ?? [],
    };
  });
}

export async function fetchPlatforms(
  supabase: StaffSession["supabase"],
  countryCodeById: Map<string, string>,
): Promise<CatalogPlatformOption[]> {
  const { data } = await supabase
    .from("universities")
    .select("id, source_key, name, country_id, website_url, application_url")
    .eq("kind", "platform").eq("is_active", true).order("name", { ascending: true });

  return (data ?? []).map((p) => ({
    id: p.id, sourceKey: p.source_key, name: p.name, countryId: p.country_id,
    countryCode: countryCodeById.get(p.country_id) ?? "", websiteUrl: p.website_url, applicationUrl: p.application_url,
  }));
}

export async function fetchTrackCatalogs(
  supabase: StaffSession["supabase"],
  params: { countryId: string; extraCountryId: string | null; studyPath: "university" | "training_center" | "both" },
  levelNames: Map<string, string>,
  fieldNames: Map<string, string>,
) {
  const wantsUniv = params.studyPath !== "training_center";
  const wantsCentre = params.studyPath !== "university";
  const loadCat = (cid: string, kind: "university" | "training_center") => fetchCascadeCountryCatalog(supabase, cid, levelNames, fieldNames, kind);
  const [initUnivs, extraUnivs, initCentres, extraCentres] = await Promise.all([
    wantsUniv ? loadCat(params.countryId, "university") : Promise.resolve([]),
    wantsUniv && params.extraCountryId ? loadCat(params.extraCountryId, "university") : Promise.resolve([]),
    wantsCentre ? loadCat(params.countryId, "training_center") : Promise.resolve([]),
    wantsCentre && params.extraCountryId ? loadCat(params.extraCountryId, "training_center") : Promise.resolve([]),
  ]);
  return { initialUniversities: [...initUnivs, ...extraUnivs], initialTrainingCentres: [...initCentres, ...extraCentres] };
}

export async function fetchAppPreselectedCountryId(supabase: StaffSession["supabase"], preselectedUniversityId?: string) {
  if (!preselectedUniversityId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(preselectedUniversityId)) return null;
  const { data } = await supabase.from("universities").select("country_id").eq("id", preselectedUniversityId).maybeSingle();
  return data?.country_id ?? null;
}

export function groupAppFeesByApp(
  rows: Array<{ id: string; application_id: string; student_id: string; amount: number; currency: string; paid_on: string; paid_by: string | null; receipt_path: string | null; recorded_by: string; created_at: string }>,
  profilesMap: Map<string, string>,
) {
  const map = new Map<string, Array<{ id: string; applicationId: string; studentId: string; amount: number; currency: string; paidOn: string; paidById: string | null; paidByName: string; receiptPath: string | null; recordedByName: string; createdAt: string }>>();
  for (const f of rows) {
    const list = map.get(f.application_id) ?? [];
    list.push({
      id: f.id, applicationId: f.application_id, studentId: f.student_id, amount: f.amount, currency: f.currency,
      paidOn: f.paid_on, paidById: f.paid_by, paidByName: f.paid_by ? (profilesMap.get(f.paid_by) ?? "") : "",
      receiptPath: f.receipt_path, recordedByName: profilesMap.get(f.recorded_by) ?? "", createdAt: f.created_at,
    });
    map.set(f.application_id, list);
  }
  return map;
}
