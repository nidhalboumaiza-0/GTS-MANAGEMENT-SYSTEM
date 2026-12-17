import { countries as flagCountryCodes, hasFlag } from "country-flag-icons";
import type { AppLocale } from "@/i18n/routing";

export interface IsoCountryEntry {
  code: string; // lowercase ISO 3166-1 alpha-2
  nameFr: string;
  nameEn: string;
  nameAr: string;
}

const EXCLUDED_ISO_CODES = new Set([
  "AC", "CP", "DG", "EA", "EU", "EZ", "IC", "TA", "UN", "XA", "XB",
]);

function safeRegionName(
  display: Intl.DisplayNames | null,
  upperCode: string,
): string {
  if (!display) return upperCode;
  try {
    return display.of(upperCode) ?? upperCode;
  } catch {
    return upperCode;
  }
}

function buildDisplayNames(locale: AppLocale): Intl.DisplayNames | null {
  try {
    return new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    return null;
  }
}

let cachedCatalog: IsoCountryEntry[] | null = null;

/**
 * Returns valid ISO 3166-1 alpha-2 countries supported by country-flag-icons with
 * French, English, and Arabic names prefilled via Intl.DisplayNames.
 */
export function getIsoCountryCatalog(): IsoCountryEntry[] {
  if (cachedCatalog) return cachedCatalog;

  const dFr = buildDisplayNames("fr");
  const dEn = buildDisplayNames("en");
  const dAr = buildDisplayNames("ar");
  const entries: IsoCountryEntry[] = [];

  for (const rawCode of flagCountryCodes) {
    const upper = rawCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(upper)) continue;
    if (EXCLUDED_ISO_CODES.has(upper) || !hasFlag(upper)) continue;

    const nameEn = safeRegionName(dEn, upper);
    if (nameEn === upper) continue;

    entries.push({
      code: upper.toLowerCase(),
      nameFr: safeRegionName(dFr, upper),
      nameEn,
      nameAr: safeRegionName(dAr, upper),
    });
  }

  entries.sort((a, b) => a.nameEn.localeCompare(b.nameEn, "en"));
  cachedCatalog = entries;
  return entries;
}
