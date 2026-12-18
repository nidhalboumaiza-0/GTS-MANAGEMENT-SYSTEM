import type { AppLocale } from "@/i18n/routing";
import type {
  ActivityChangePair,
  ActivityChangesMap,
  ActivityLookupMaps,
} from "./types";

const DOC_STATUSES = new Set([
  "missing",
  "received",
  "to_translate",
  "translated",
  "validated",
  "rejected",
]);

const FILE_STATUSES = new Set(["open", "completed", "archived"]);
const APP_STATUSES = new Set(["preparing", "submitted", "accepted", "refused", "withdrawn"]);

export function asString(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

export function getLocalizedDocumentName(
  details: Record<string, unknown>,
  locale: AppLocale,
  fallbackLabel: string,
): string {
  const key =
    locale === "fr"
      ? "document_name_fr"
      : locale === "ar"
        ? "document_name_ar"
        : "document_name_en";

  return (
    asString(details[key]) ??
    asString(details.document_name_en) ??
    asString(details.document_name_fr) ??
    asString(details.document_code) ??
    fallbackLabel
  );
}

export function getLocalizedConfigName(
  details: Record<string, unknown>,
  locale: AppLocale,
  fallbackLabel: string,
): string {
  const key =
    locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";

  return (
    asString(details[key]) ??
    asString(details.name_en) ??
    asString(details.name_fr) ??
    asString(details.code) ??
    asString(details.key) ??
    fallbackLabel
  );
}

export interface FormatValueTranslator {
  emptyValue: string;
  boolTrue: string;
  boolFalse: string;
  roleLabel: (role: string) => string;
  docStatusLabel: (status: string) => string;
  fileStatusLabel: (status: string) => string;
  appStatusLabel?: (status: string) => string;
}

function formatStatusValue(
  str: string,
  t: FormatValueTranslator,
): string {
  if (DOC_STATUSES.has(str)) return t.docStatusLabel(str);
  if (FILE_STATUSES.has(str)) return t.fileStatusLabel(str);
  if (APP_STATUSES.has(str) && t.appStatusLabel) return t.appStatusLabel(str);
  return str;
}

export function formatActivityValue(
  field: string,
  raw: unknown,
  lookups: ActivityLookupMaps,
  t: FormatValueTranslator,
): string {
  if (raw === null || raw === undefined || raw === "") {
    return t.emptyValue;
  }
  if (Array.isArray(raw)) {
    return raw.length === 0 ? t.emptyValue : raw.map(String).join(", ");
  }
  if (typeof raw === "boolean") {
    return raw ? t.boolTrue : t.boolFalse;
  }

  const str = String(raw);
  const lookupMap: Record<string, string | undefined> = {
    assigned_to: lookups.staffNames[str],
    country_id: lookups.countryNames[str],
    level_id: lookups.levelNames[str],
    desired_study_field_id: lookups.studyFieldNames?.[str],
    role: t.roleLabel(str),
    status: formatStatusValue(str, t),
  };

  return field in lookupMap ? (lookupMap[field] ?? str) : str;
}

export function parseChangesMap(raw: unknown): ActivityChangesMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: ActivityChangesMap = {};
  for (const [key, val] of Object.entries(raw)) {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const pair = val as Record<string, unknown>;
      if ("before" in pair || "after" in pair) {
        result[key] = {
          before: pair.before ?? null,
          after: pair.after ?? null,
        } satisfies ActivityChangePair;
      }
    }
  }
  return result;
}
