/**
 * Normalizes Tunisian local 8-digit inputs (e.g. "22 123 456" -> "+216 22 123 456")
 * while keeping explicit international numbers (+... or 00...) intact.
 */
export function normalizeStudentPhone(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const compact = trimmed.replace(/\s+/g, " ");
  const digitsOnly = compact.replace(/\D/g, "");
  if (!compact.startsWith("+") && !compact.startsWith("00") && digitsOnly.length === 8) {
    return `+216 ${digitsOnly.slice(0, 2)} ${digitsOnly.slice(2, 5)} ${digitsOnly.slice(5)}`;
  }
  return compact;
}

export function isValidStudentPhone(raw: string | null | undefined): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return true;
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}
