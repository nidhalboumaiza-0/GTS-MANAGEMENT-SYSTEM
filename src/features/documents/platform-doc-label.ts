import type { AppLocale } from "@/i18n/routing";

const PLATFORM_LABELS: Record<string, Record<AppLocale, string>> = {
  fr: {
    fr: "Attestation Campus France (Études en France)",
    en: "Campus France (Études en France) certificate",
    ar: "شهادة كامبوس فرانس (Études en France)",
  },
  it: {
    fr: "Attestation de pré-inscription Universitaly",
    en: "Universitaly pre-enrolment summary",
    ar: "شهادة التسجيل المسبق Universitaly",
  },
  de: {
    fr: "Attestation uni-assist (VPD)",
    en: "uni-assist (VPD) certificate",
    ar: "شهادة uni-assist (VPD)",
  },
};

const GENERIC_PLATFORM_LABEL: Record<AppLocale, string> = {
  fr: "Attestation de plateforme de candidature",
  en: "Application platform certificate",
  ar: "شهادة منصة الترشح الجامعي",
};

/** Resolves a country-appropriate title for `platform_certificate` so non-French files never say Campus France. */
export function resolveDocumentDisplayName(
  code: string,
  defaultName: string,
  locale: AppLocale,
  countryCode?: string | null,
): string {
  if (code !== "platform_certificate") return defaultName;
  const norm = (countryCode ?? "").trim().toLowerCase();
  return PLATFORM_LABELS[norm]?.[locale] ?? GENERIC_PLATFORM_LABEL[locale];
}
