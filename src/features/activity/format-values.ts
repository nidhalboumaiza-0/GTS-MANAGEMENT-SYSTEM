import type { AppLocale } from "@/i18n/routing";
import type {
  ActivityChangePair,
  ActivityChangesMap,
  ActivityLookupMaps,
} from "./types";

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

export function formatActivityValue(
  field: string,
  raw: unknown,
  lookups: ActivityLookupMaps,
  t: {
    emptyValue: string;
    boolTrue: string;
    boolFalse: string;
    roleLabel: (role: string) => string;
    docStatusLabel: (status: string) => string;
    fileStatusLabel: (status: string) => string;
  },
): string {
  if (raw === null || raw === undefined || raw === "") {
    return t.emptyValue;
  }

  if (typeof raw === "boolean") {
    return raw ? t.boolTrue : t.boolFalse;
  }

  const str = String(raw);

  if (field === "assigned_to") {
    return lookups.staffNames[str] ?? str;
  }
  if (field === "country_id") {
    return lookups.countryNames[str] ?? str;
  }
  if (field === "level_id") {
    return lookups.levelNames[str] ?? str;
  }
  if (field === "role") {
    return t.roleLabel(str);
  }
  if (field === "status") {
    if (
      [
        "missing",
        "received",
        "to_translate",
        "translated",
        "validated",
        "rejected",
      ].includes(str)
    ) {
      return t.docStatusLabel(str);
    }
    if (["open", "completed", "archived"].includes(str)) {
      return t.fileStatusLabel(str);
    }
  }

  return str;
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
