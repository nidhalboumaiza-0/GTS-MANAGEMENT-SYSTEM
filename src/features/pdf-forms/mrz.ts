import type { MrzCheckResult, StudentSex } from "./types";

const WEIGHTS = [7, 3, 1] as const;

function charValue(ch: string): number {
  if (ch === "<") return 0;
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48;
  return code >= 65 && code <= 90 ? code - 55 : 0;
}

/** Computes ICAO 9303 Mod-10 check digit using weights 7, 3, 1. */
export function computeMrzCheckDigit(field: string): number {
  let sum = 0;
  const clean = field.toUpperCase();
  for (let i = 0; i < clean.length; i += 1) sum += charValue(clean[i]) * WEIGHTS[i % 3];
  return sum % 10;
}

const cleanMrz = (raw: string) => raw.replace(/<+/g, " ").replace(/\s+/g, " ").trim() || null;

function parseMrzDate(yymmdd: string, kind: "birth" | "expiry"): string | null {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  const dd = Number(yymmdd.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const century = kind === "expiry" ? 2000 : yy > (new Date().getFullYear() % 100) + 1 ? 1900 : 2000;
  return `${century + yy}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
}

function checkDigit(label: string, data: string, expectedChar: string, warnings: string[]): void {
  const computed = String(computeMrzCheckDigit(data));
  if (expectedChar !== computed) warnings.push(`${label}: expected check digit ${computed}, got ${expectedChar}`);
}

const parseSex = (ch: string): StudentSex | null => (ch === "M" || ch === "F" ? ch : ch === "<" || ch === "X" ? "X" : null);

function validateTd3Line2(line2: string): string[] {
  const warnings: string[] = [];
  const doc = line2.slice(0, 9);
  const birth = line2.slice(13, 19);
  const expiry = line2.slice(21, 27);
  const personal = line2.slice(28, 42);
  checkDigit("document_number", doc, line2[9], warnings);
  checkDigit("birth_date", birth, line2[19], warnings);
  checkDigit("expiry_date", expiry, line2[27], warnings);
  if (personal !== "<<<<<<<<<<<<<<" || line2[42] !== "<") {
    checkDigit("personal_number", personal, line2[42] === "<" ? "0" : line2[42], warnings);
  }
  checkDigit("composite", `${doc}${line2[9]}${birth}${line2[19]}${expiry}${line2[27]}${personal}${line2[42]}`, line2[43], warnings);
  return warnings;
}

/** Parses and validates ICAO 9303 TD3 passport MRZ (2 lines x 44 characters). */
export function parseAndVerifyTd3Mrz(line1Raw: string | null | undefined, line2Raw: string | null | undefined): MrzCheckResult {
  const l1 = (line1Raw ?? "").toUpperCase().replace(/\s+/g, "");
  const l2 = (line2Raw ?? "").toUpperCase().replace(/\s+/g, "");
  if (l1.length < 44 || l2.length < 44) {
    return {
      detected: false, valid: false, warnings: l1 || l2 ? ["MRZ length invalid (expected 2x44 chars)"] : [],
      fields: { documentNumber: null, nationality: null, surname: null, givenNames: null, birthDate: null, sex: null, expiryDate: null, personalNumber: null },
    };
  }
  const line2 = l2.slice(0, 44);
  const warnings = validateTd3Line2(line2);
  const [surnameRaw = "", givenRaw = ""] = l1.slice(5, 44).split("<<");
  return {
    detected: true,
    valid: warnings.length === 0,
    warnings,
    fields: {
      documentNumber: cleanMrz(line2.slice(0, 9)),
      nationality: cleanMrz(line2.slice(10, 13)),
      surname: cleanMrz(surnameRaw),
      givenNames: cleanMrz(givenRaw),
      birthDate: parseMrzDate(line2.slice(13, 19), "birth"),
      sex: parseSex(line2[20]),
      expiryDate: parseMrzDate(line2.slice(21, 27), "expiry"),
      personalNumber: cleanMrz(line2.slice(28, 42)),
    },
  };
}
