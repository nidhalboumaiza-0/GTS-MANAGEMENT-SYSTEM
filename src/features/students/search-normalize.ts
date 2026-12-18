// Client/unit mirror of public.normalize_search_text and public.normalize_phone_digits in Postgres.
// Keeps search input previews and unit tests aligned with database pg_trgm search normalization.

const ARABIC_DIACRITICS_AND_TATWEEL = /[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]+/g;
const LATIN_COMBINING_MARKS = /[\u0300-\u036f]/g;

const ARABIC_CHAR_MAP: Readonly<Record<string, string>> = {
  "أ": "ا",
  "إ": "ا",
  "آ": "ا",
  "ٱ": "ا",
  "ى": "ي",
  "ة": "ه",
};

export function normalizeStudentSearchText(input: string | null | undefined): string {
  if (!input) return "";
  const stripped = input
    .normalize("NFD")
    .replace(LATIN_COMBINING_MARKS, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_AND_TATWEEL, "");

  let mapped = "";
  for (const ch of stripped) {
    mapped += ARABIC_CHAR_MAP[ch] ?? ch;
  }
  return mapped.replace(/\s+/g, " ").trim();
}

export function normalizeStudentPhoneDigits(input: string | null | undefined): string {
  if (!input) return "";
  return input.replace(/[^0-9]+/g, "");
}
