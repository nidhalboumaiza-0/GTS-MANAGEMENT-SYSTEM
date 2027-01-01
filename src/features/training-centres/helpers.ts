import type { AppLocale } from "@/i18n/routing";
import type { TrainingListFilters, TrainingOwnership, TriState } from "./types";

export const TRAINING_PAGE_SIZE = 24;
export const TRAINING_OWNERSHIP_VALUES: readonly TrainingOwnership[] = ["public", "private", "public_private"];
export const TRAINING_TRISTATE_VALUES: readonly TriState[] = ["yes", "unclear", "no"];
export const TRAINING_LANGUAGES = ["french", "english", "german", "italian", "spanish", "portuguese", "romanian"] as const;

export function safeExternalHref(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function normalizeTuitionText(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

export function getTriStatePresentation(value: TriState): {
  tone: "success" | "warning" | "danger";
  labelKey: "yes" | "unclear" | "no";
} {
  if (value === "yes") return { tone: "success", labelKey: "yes" };
  if (value === "no") return { tone: "danger", labelKey: "no" };
  return { tone: "warning", labelKey: "unclear" };
}

function readParam(params: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const val = params[key];
  const raw = Array.isArray(val) ? val[0] : val;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function asTriState(val: string | undefined): TriState | undefined {
  return val === "yes" || val === "no" || val === "unclear" ? val : undefined;
}

function asOwnership(val: string | undefined): TrainingOwnership | undefined {
  return val === "public" || val === "private" || val === "public_private" ? val : undefined;
}

export function parseTrainingFilters(
  params: Record<string, string | string[] | undefined>,
  countryCode?: string,
): TrainingListFilters {
  const rawPage = Number.parseInt(readParam(params, "page") ?? "1", 10);
  const rawApp = readParam(params, "apprenticeship");
  return {
    countryCode: countryCode?.toLowerCase(),
    fieldCode: readParam(params, "domain"),
    cityOrRegion: readParam(params, "loc"),
    teachingLang: readParam(params, "lang"),
    studentVisa: asTriState(readParam(params, "visa")),
    acceptsNonEu: asTriState(readParam(params, "nonEu")),
    ownership: asOwnership(readParam(params, "type")),
    apprenticeship: rawApp === "yes" || rawApp === "no" ? rawApp : undefined,
    q: readParam(params, "q"),
    showInactive: readParam(params, "inactive") === "1",
    page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
  };
}

export function serializeTrainingFilters(filters: TrainingListFilters): string {
  const sp = new URLSearchParams();
  if (filters.fieldCode) sp.set("domain", filters.fieldCode);
  if (filters.cityOrRegion) sp.set("loc", filters.cityOrRegion);
  if (filters.teachingLang) sp.set("lang", filters.teachingLang);
  if (filters.studentVisa) sp.set("visa", filters.studentVisa);
  if (filters.acceptsNonEu) sp.set("nonEu", filters.acceptsNonEu);
  if (filters.ownership) sp.set("type", filters.ownership);
  if (filters.apprenticeship) sp.set("apprenticeship", filters.apprenticeship);
  if (filters.q) sp.set("q", filters.q);
  if (filters.showInactive) sp.set("inactive", "1");
  if (filters.page > 1) sp.set("page", String(filters.page));
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export function formatIntakeMonthsList(months: number[] | null, locale: AppLocale): string[] {
  if (!months || months.length === 0) return [];
  const intlLocale = locale === "ar" ? "ar-TN" : locale === "fr" ? "fr-FR" : "en-GB";
  const fmt = new Intl.DateTimeFormat(intlLocale, { month: "short", timeZone: "UTC" });
  return [...months]
    .filter((m) => m >= 1 && m <= 12)
    .sort((a, b) => a - b)
    .map((m) => fmt.format(new Date(Date.UTC(2026, m - 1, 1))));
}

export function localeCol(locale: AppLocale): "name_fr" | "name_en" | "name_ar" {
  return locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
}
