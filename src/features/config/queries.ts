import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import type {
  AgencySettings,
  ConfigCountry,
  ConfigDocumentType,
  ConfigLevel,
  ConfigRequirement,
  RequirementsMatrixData,
} from "./types";

function mapCountryRow(r: {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  is_active: boolean;
  sort_order: number;
}): ConfigCountry {
  return {
    id: r.id,
    code: r.code,
    nameFr: r.name_fr,
    nameEn: r.name_en,
    nameAr: r.name_ar,
    isActive: r.is_active,
    sortOrder: r.sort_order,
  };
}

function mapCatalogRow(r: {
  id: string;
  code: string;
  name_fr: string;
  name_en: string;
  name_ar: string;
  is_active: boolean;
  sort_order: number;
}): ConfigLevel {
  return {
    id: r.id,
    code: r.code,
    nameFr: r.name_fr,
    nameEn: r.name_en,
    nameAr: r.name_ar,
    isActive: r.is_active,
    sortOrder: r.sort_order,
  };
}

export async function getCountriesConfig(
  locale: AppLocale,
): Promise<ConfigCountry[]> {
  const session = await requireAdmin({ locale });
  const { data, error } = await session.supabase
    .from("countries")
    .select("id, code, name_fr, name_en, name_ar, is_active, sort_order")
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });

  if (error) throw new Error(`Failed loading countries: ${error.message}`);
  return (data ?? []).map(mapCountryRow);
}

export async function getLevelsConfig(
  locale: AppLocale,
): Promise<ConfigLevel[]> {
  const session = await requireAdmin({ locale });
  const { data, error } = await session.supabase
    .from("levels")
    .select("id, code, name_fr, name_en, name_ar, is_active, sort_order")
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });

  if (error) throw new Error(`Failed loading levels: ${error.message}`);
  return (data ?? []).map(mapCatalogRow);
}

export async function getDocumentTypesConfig(
  locale: AppLocale,
): Promise<ConfigDocumentType[]> {
  const session = await requireAdmin({ locale });
  const { data, error } = await session.supabase
    .from("document_types")
    .select("id, code, name_fr, name_en, name_ar, is_active, sort_order")
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });

  if (error) throw new Error(`Failed loading document types: ${error.message}`);
  return (data ?? []).map(mapCatalogRow);
}

function unwrapData<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return (res.data ?? []) as T;
}

function buildOpenCounts(rows: Array<{ country_id: string; level_id: string }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const key = `${row.country_id}:${row.level_id}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export async function getRequirementsMatrixData(locale: AppLocale): Promise<RequirementsMatrixData> {
  const session = await requireAdmin({ locale });
  const [countriesRes, levelsRes, docTypesRes, reqsRes, openStudentsRes] =
    await Promise.all([
      session.supabase.from("countries").select("id, code, name_fr, name_en, name_ar, is_active, sort_order").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
      session.supabase.from("levels").select("id, code, name_fr, name_en, name_ar, is_active, sort_order").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
      session.supabase.from("document_types").select("id, code, name_fr, name_en, name_ar, is_active, sort_order").order("sort_order", { ascending: true }).order("name_en", { ascending: true }),
      session.supabase.from("requirements").select("id, country_id, level_id, document_type_id, needs_translation"),
      session.supabase.from("students").select("country_id, level_id").eq("status", "open"),
    ]);

  const requirements: ConfigRequirement[] = unwrapData(reqsRes).map((r) => ({
    id: r.id,
    countryId: r.country_id,
    levelId: r.level_id,
    documentTypeId: r.document_type_id,
    needsTranslation: r.needs_translation,
  }));

  return {
    countries: unwrapData(countriesRes).map(mapCountryRow),
    levels: unwrapData(levelsRes).map(mapCatalogRow),
    documentTypes: unwrapData(docTypesRes).map(mapCatalogRow),
    requirements,
    openCountsByPair: buildOpenCounts(unwrapData(openStudentsRes)),
  };
}

function parseIntSetting(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isInteger(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number.parseInt(raw, 10);
    if (Number.isInteger(n)) return n;
  }
  return fallback;
}

function parseFloatSetting(raw: unknown, fallback: number): number {
  const num =
    typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseFloat(raw) : Number.NaN;
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function parseLocaleSetting(raw: unknown): AppLocale {
  if (raw === "fr" || raw === "en" || raw === "ar") return raw;
  return "ar";
}

function parseBoolSetting(raw: unknown): boolean {
  if (raw === true) return true;
  if (typeof raw === "string") return raw.trim().toLowerCase() === "true";
  return false;
}

function parseTextSetting(raw: unknown, max = 500): string {
  return typeof raw === "string" ? raw.trim().slice(0, max) : "";
}

export async function getAgencySettings(
  locale: AppLocale,
): Promise<AgencySettings> {
  const session = await requireAdmin({ locale });
  const { data, error } = await session.supabase
    .from("app_settings")
    .select("key, value");

  if (error) throw new Error(`Failed loading settings: ${error.message}`);

  const map = new Map<string, unknown>(
    (data ?? []).map((row) => [row.key, row.value]),
  );

  return {
    summaryLanguage: parseLocaleSetting(map.get("summary_language")),
    passportExpiryWarningMonths: parseIntSetting(map.get("passport_expiry_warning_months"), 6),
    emailRetentionMonths: parseIntSetting(map.get("email_retention_months"), 12),
    emailSyncStartDays: parseIntSetting(map.get("email_sync_start_days"), 30),
    aiDailyLimitPerUser: parseIntSetting(map.get("ai_daily_limit_per_user"), 50),
    aiMonthlyBudgetUsd: parseFloatSetting(map.get("ai_monthly_budget_usd"), 10),
    aiChatDailyLimitPerUser: parseIntSetting(map.get("ai_chat_daily_limit_per_user"), 60),
    aiChatMaxAnswerTokens: parseIntSetting(map.get("ai_chat_max_answer_tokens"), 800),
    aiChatMaxDraftTokens: parseIntSetting(map.get("ai_chat_max_draft_tokens"), 1500),
    aiChatMemoryLimitTokens: parseIntSetting(map.get("ai_chat_memory_limit_tokens"), 30000),
    catalogWebsiteCheckEnabled: map.get("catalog_website_check_enabled") === true,
    studentPortalEnabled: parseBoolSetting(map.get("student_portal_enabled")),
    studentPortalAllowFiles: parseBoolSetting(map.get("student_portal_allow_files")),
    studentPortalAllowPayments: parseBoolSetting(map.get("student_portal_allow_payments")),
    studentPortalContactText: parseTextSetting(map.get("student_portal_contact_text")),
  };
}
