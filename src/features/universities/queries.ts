import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, requireUser, type StaffSession } from "@/lib/auth";
import { TRAINING_CENTER_KIND } from "./catalog-kinds";
import type { TeachingLanguage } from "./importer";
import {
  fetchAllPaged,
  fetchCatalogReferences,
  hydrateUniversityListItems,
  type CatalogReferenceBundle,
  type RawUnivRow,
} from "./queries-helpers";
import { parseRequiredDocumentsJson } from "./schemas";
import type {
  StudyFieldAdminItem,
  UniversityDetail,
  UniversityKind,
  UniversityListItem,
  UniversityPickerOption,
  UniversityProgramItem,
  UniversityReportItem,
  UniversityReportStatus,
} from "./types";

const uuidSchema = z.string().uuid();

async function hydrateDetailPrograms(
  supabase: StaffSession["supabase"],
  universityId: string,
  refs: CatalogReferenceBundle,
): Promise<UniversityProgramItem[]> {
  const { data } = await supabase
    .from("university_programs")
    .select("id, university_id, name, study_field_id, level_id, teaching_language, is_free, fee_amount, fee_currency, url, notes, is_active")
    .eq("university_id", universityId)
    .order("name", { ascending: true });

  return (data ?? []).map((p) => ({
    id: p.id,
    universityId: p.university_id,
    name: p.name,
    studyFieldId: p.study_field_id,
    studyFieldName: p.study_field_id ? (refs.fieldById.get(p.study_field_id)?.name ?? null) : null,
    levelId: p.level_id,
    levelName: p.level_id ? (refs.levelById.get(p.level_id)?.name ?? null) : null,
    teachingLanguage: p.teaching_language,
    isFree: p.is_free,
    feeAmount: p.fee_amount,
    feeCurrency: p.fee_currency,
    url: p.url,
    notes: p.notes,
    isActive: p.is_active,
  }));
}

export async function getUniversityDetail(
  locale: AppLocale,
  universityId: string,
): Promise<UniversityDetail | null> {
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(universityId).success) return null;
  const isAdmin = session.profile.role === "admin";
  const refs = await fetchCatalogReferences(session.supabase, locale);

  const [univRes, uLevelsRes, uFieldsRes, favRes, programs, reportsRes] = await Promise.all([
    session.supabase.from("universities").select("id, kind, source_key, name, country_id, city, region, website_url, application_url, contact_email, phone, accepts_tunisian, how_to_apply, language_requirement, teaching_languages, offers_doctorate, doctorate_how_to_apply, doctorate_language_requirement, required_documents, source, last_checked_at, is_free, default_fee_amount, fee_currency, email_domains, notes, is_active").eq("id", universityId).neq("kind", TRAINING_CENTER_KIND).maybeSingle(),
    session.supabase.from("university_levels").select("level_id").eq("university_id", universityId),
    session.supabase.from("university_study_fields").select("study_field_id, source_label").eq("university_id", universityId),
    session.supabase.from("university_favourites").select("university_id").eq("university_id", universityId).eq("user_id", session.user.id).maybeSingle(),
    hydrateDetailPrograms(session.supabase, universityId, refs),
    isAdmin ? session.supabase.from("university_reports").select("id", { count: "exact", head: true }).eq("university_id", universityId).eq("status", "open") : Promise.resolve({ count: 0 }),
  ]);

  if (univRes.error || !univRes.data) return null;
  const u = univRes.data;
  const country = refs.countryById.get(u.country_id);
  const levels = (uLevelsRes.data ?? []).map((r) => refs.levelById.get(r.level_id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const fields = (uFieldsRes.data ?? [])
    .map((r) => {
      const f = refs.fieldById.get(r.study_field_id);
      return f ? { ...f, sourceLabel: r.source_label } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return {
    id: u.id, kind: u.kind as UniversityKind, sourceKey: u.source_key, name: u.name,
    countryId: u.country_id, countryCode: country?.code ?? "", countryName: country?.name ?? "",
    city: u.city, region: u.region, websiteUrl: u.website_url, applicationUrl: u.application_url,
    contactEmail: u.contact_email, phone: u.phone, acceptsTunisian: u.accepts_tunisian,
    howToApply: u.how_to_apply, languageRequirement: u.language_requirement,
    teachingLanguages: u.teaching_languages as TeachingLanguage[], offersDoctorate: u.offers_doctorate,
    doctorateHowToApply: u.doctorate_how_to_apply, doctorateLanguageRequirement: u.doctorate_language_requirement,
    requiredDocuments: parseRequiredDocumentsJson(u.required_documents),
    source: u.source, lastCheckedAt: u.last_checked_at, isFree: u.is_free,
    defaultFeeAmount: u.default_fee_amount, feeCurrency: u.fee_currency,
    emailDomains: u.email_domains, notes: u.notes, isActive: u.is_active,
    isFavourite: Boolean(favRes.data), levels, fields, programs,
    openReportCount: reportsRes.count ?? 0, isAdmin,
  };
}

export async function getUniversityFormOptions(locale: AppLocale) {
  const session = await requireUser({ locale });
  const refs = await fetchCatalogReferences(session.supabase, locale);
  return { countries: refs.countries, levels: refs.levels, fields: refs.fields };
}

export async function getFavouriteUniversities(locale: AppLocale): Promise<UniversityListItem[]> {
  const session = await requireUser({ locale });
  const [refs, favsRes] = await Promise.all([
    fetchCatalogReferences(session.supabase, locale),
    session.supabase.from("university_favourites").select("university_id").eq("user_id", session.user.id).order("created_at", { ascending: false }),
  ]);
  const ids = (favsRes.data ?? []).map((f) => f.university_id);
  if (ids.length === 0) return [];
  const { data: rows } = await session.supabase
    .from("universities")
    .select("id, kind, name, country_id, city, region, website_url, application_url, accepts_tunisian, offers_doctorate, teaching_languages, is_active")
    .in("id", ids)
    .neq("kind", TRAINING_CENTER_KIND)
    .order("name", { ascending: true });
  return hydrateUniversityListItems(session.supabase, session.user.id, (rows ?? []) as RawUnivRow[], refs);
}

export async function getCompareUniversitiesData(
  locale: AppLocale,
  ids: string[],
): Promise<{ selected: UniversityDetail[]; pickerOptions: UniversityPickerOption[] }> {
  const session = await requireUser({ locale });
  const refs = await fetchCatalogReferences(session.supabase, locale);
  const validIds = [...new Set(ids.filter((id) => uuidSchema.safeParse(id).success))].slice(0, 3);
  const [selectedRaw, allActive] = await Promise.all([
    Promise.all(validIds.map((id) => getUniversityDetail(locale, id))),
    fetchAllPaged((from, to) => session.supabase.from("universities").select("id, name, country_id, city").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND).order("name", { ascending: true }).range(from, to)),
  ]);
  const pickerOptions = allActive.map((u) => {
    const country = refs.countryById.get(u.country_id);
    return { id: u.id, name: u.name, countryCode: country?.code ?? "", countryName: country?.name ?? "", city: u.city };
  });
  return { selected: selectedRaw.filter((u): u is UniversityDetail => u !== null), pickerOptions };
}

export async function getUniversityPickerOptions(locale: AppLocale): Promise<UniversityPickerOption[]> {
  const session = await requireUser({ locale });
  const [refs, allActive] = await Promise.all([
    fetchCatalogReferences(session.supabase, locale),
    fetchAllPaged((from, to) => session.supabase.from("universities").select("id, name, country_id, city").eq("is_active", true).neq("kind", TRAINING_CENTER_KIND).order("name", { ascending: true }).range(from, to)),
  ]);
  return allActive.map((u) => {
    const country = refs.countryById.get(u.country_id);
    return { id: u.id, name: u.name, countryCode: country?.code ?? "", countryName: country?.name ?? "", city: u.city };
  });
}

export async function getUniversityReportsAdmin(locale: AppLocale): Promise<UniversityReportItem[]> {
  const session = await requireAdmin({ locale });
  const [refs, reportsRes, profilesRes] = await Promise.all([
    fetchCatalogReferences(session.supabase, locale),
    session.supabase.from("university_reports").select("id, university_id, reported_by, message, status, handled_by, handled_at, created_at").order("created_at", { ascending: false }),
    session.supabase.from("profiles").select("id, full_name"),
  ]);
  const reports = reportsRes.data ?? [];
  const uIds = [...new Set(reports.map((r) => r.university_id))];
  const { data: univs } = uIds.length > 0 ? await session.supabase.from("universities").select("id, name, country_id").in("id", uIds) : { data: [] };
  const uMap = new Map((univs ?? []).map((u) => [u.id, u]));
  const pMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));

  return reports.map((r) => {
    const u = uMap.get(r.university_id);
    const country = u ? refs.countryById.get(u.country_id) : undefined;
    return {
      id: r.id,
      universityId: r.university_id,
      universityName: u?.name ?? "",
      countryCode: country?.code ?? "",
      countryName: country?.name ?? "",
      reportedByName: pMap.get(r.reported_by) ?? "",
      message: r.message,
      status: r.status as UniversityReportStatus,
      handledByName: r.handled_by ? (pMap.get(r.handled_by) ?? null) : null,
      handledAt: r.handled_at,
      createdAt: r.created_at,
    };
  });
}

export async function getStudyFieldsAdmin(locale: AppLocale): Promise<StudyFieldAdminItem[]> {
  const session = await requireAdmin({ locale });
  const [fieldsRes, aliases] = await Promise.all([
    session.supabase.from("study_fields").select("id, code, name_fr, name_en, name_ar, sort_order, is_active").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
    fetchAllPaged((from, to) => session.supabase.from("study_field_aliases").select("study_field_id").range(from, to)),
  ]);
  const aliasCounts = new Map<string, number>();
  for (const a of aliases) aliasCounts.set(a.study_field_id, (aliasCounts.get(a.study_field_id) ?? 0) + 1);
  return (fieldsRes.data ?? []).map((f) => ({
    id: f.id, code: f.code, nameFr: f.name_fr, nameEn: f.name_en, nameAr: f.name_ar,
    sortOrder: f.sort_order, isActive: f.is_active, aliasCount: aliasCounts.get(f.id) ?? 0,
  }));
}

export { getUniversityContacts } from "./contacts-queries";
