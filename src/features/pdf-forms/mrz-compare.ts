import type { MrzCheckResult, MrzFieldMismatch, PassportExtractedFields } from "./types";

function normCmp(val: string | null | undefined): string {
  return (val ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function isSamePassportNumber(a: string | null, b: string | null): boolean {
  return normCmp(a).replace(/\s+/g, "") === normCmp(b).replace(/\s+/g, "");
}

function isSameName(ai: string | null, mrz: string | null): boolean {
  const nAi = normCmp(ai);
  const nMrz = normCmp(mrz);
  if (!nAi || !nMrz) return true;
  if (nAi === nMrz) return true;
  // MRZ truncates long names at 39 chars total; prefix match covers that safely.
  return nAi.startsWith(nMrz) || nMrz.startsWith(nAi);
}

/**
 * Compares ICAO 9303 TD3 MRZ decoded fields against AI-extracted visual fields (A12).
 * Returns disagreements so staff must explicitly choose which value to keep.
 */
export function compareMrzWithExtracted(
  mrz: MrzCheckResult,
  extracted: PassportExtractedFields,
): MrzFieldMismatch[] {
  if (!mrz.detected) return [];
  const f = mrz.fields;
  const out: MrzFieldMismatch[] = [];
  const push = (field: string, aiValue: string | null, mrzValue: string | null, same: boolean) => {
    if (aiValue && mrzValue && !same) out.push({ field, aiValue, mrzValue });
  };

  push("passportNumber", extracted.passportNumber, f.documentNumber, isSamePassportNumber(extracted.passportNumber, f.documentNumber));
  push("birthDate", extracted.birthDate, f.birthDate, normCmp(extracted.birthDate) === normCmp(f.birthDate));
  push("passportExpiry", extracted.passportExpiryDate, f.expiryDate, normCmp(extracted.passportExpiryDate) === normCmp(f.expiryDate));
  push("sex", extracted.sex, f.sex, normCmp(extracted.sex) === normCmp(f.sex));
  push("nationality", extracted.nationality, f.nationality, isSameNationality(extracted.nationality, f.nationality));
  push("lastName", extracted.lastName, f.surname, isSameName(extracted.lastName, f.surname));
  push("firstName", extracted.firstName, f.givenNames, isSameName(extracted.firstName, f.givenNames));
  return out;
}

const NAT_ISO_MAP: Record<string, string[]> = {
  TUN: ["TUN", "TUNISIAN", "TUNISIEN", "TUNISIENNE", "TUNISIA", "TUNISIE"],
  FRA: ["FRA", "FRENCH", "FRANCAIS", "FRANCAISE", "FRANCE"],
  DZA: ["DZA", "ALGERIAN", "ALGERIEN", "ALGERIENNE", "ALGERIA", "ALGERIE"],
  MAR: ["MAR", "MOROCCAN", "MAROCAIN", "MAROCAINE", "MOROCCO", "MAROC"],
};

function isSameNationality(aiVal: string | null, mrzIso3: string | null): boolean {
  const a = normCmp(aiVal);
  const b = normCmp(mrzIso3);
  if (!a || !b) return true;
  if (a === b) return true;
  const aliases = NAT_ISO_MAP[b];
  return Boolean(aliases && aliases.includes(a));
}
