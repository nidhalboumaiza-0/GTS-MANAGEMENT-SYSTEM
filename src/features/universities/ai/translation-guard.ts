import crypto from "node:crypto";

const URL_RE = /https?:\/\/[^\s)>"']+/gi;
// C1: Case-sensitive uppercase-only test names so "act" never triggers "ACT".
const TEST_TOKEN_RE = /\b(TCF|TEF|IELTS|TOEFL|DELF|DALF|GMAT|GRE|SAT|ACT|CAE|CPE|C1|C2|B1|B2|A2)\b/g;

const ARABIC_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "٫": ".", "٬": ",",
};

const MONTH_MAP: Array<[RegExp, number]> = [
  [/\b(?:jan(?:uary)?|janvier|janv\.?)\b|جانفي|يناير/giu, 1],
  [/\b(?:feb(?:ruary)?|f[eé]vrier|f[eé]vr\.?)\b|فيفري|فبراير/giu, 2],
  [/\b(?:mar(?:ch)?|mars)\b|مارس/giu, 3],
  [/\b(?:apr(?:il)?|avril|avr\.?)\b|أفريل|افريل|أبريل|ابريل/giu, 4],
  [/\b(?:may|mai)\b|ماي|مايو/giu, 5],
  [/\b(?:jun(?:e)?|juin)\b|جوان|يونيو/giu, 6],
  [/\b(?:jul(?:y)?|juillet|juil\.?)\b|جويلية|يوليو/giu, 7],
  [/\b(?:aug(?:ust)?|ao[uû]t)\b|أوت|اوت|أغسطس|اغسطس/giu, 8],
  [/\b(?:sep(?:t(?:ember)?)?|septembre)\b|سبتمبر/giu, 9],
  [/\b(?:oct(?:ober)?|octobre)\b|أكتوبر|اكتوبر/giu, 10],
  [/\b(?:nov(?:ember)?|novembre)\b|نوفمبر/giu, 11],
  [/\b(?:dec(?:ember)?|d[eé]cembre|d[eé]c\.?)\b|ديسمبر/giu, 12],
];

function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩٫٬]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);
}

function normalizeNumberString(raw: string): string {
  const s = raw.replace(/[\s\u00a0\u202f]/g, "");
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) return s.replace(/,/g, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s)) return s.replace(/\./g, "").replace(/,/g, ".");
  const normalized = s.replace(/,/g, ".");
  const num = Number(normalized);
  return Number.isFinite(num) ? String(num) : normalized;
}

/** Extracts full multiset of numbers (preserving duplicates), normalized across separators & Arabic digits. */
export function extractNormalizedNumbers(text: string): string[] {
  const clean = toLatinDigits(text).replace(URL_RE, " ");
  const matches = clean.match(/\d{1,3}(?:[.,\s\u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g) ?? [];
  return matches.map(normalizeNumberString).sort();
}

/** Extracts written day+month pairs across FR, EN, and AR (incl. Tunisian month names). */
export function extractWrittenMonthDays(text: string): string[] {
  const clean = toLatinDigits(text);
  const found: string[] = [];
  for (const [re, month] of MONTH_MAP) {
    const pattern = new RegExp(`(?:\\b(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(?:de\\s+|of\\s+)?(?:${re.source})|(?:${re.source})\\s+(\\d{1,2})(?:er|st|nd|rd|th)?\\b)`, "giu");
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(clean)) !== null) {
      const day = Number(m[1] || m[2]);
      if (day >= 1 && day <= 31) found.push(`${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    }
  }
  return found.sort();
}

function diffMultisets(orig: string[], trans: string[], prefix: string): string[] {
  const counts = new Map<string, number>();
  for (const item of orig) counts.set(item, (counts.get(item) ?? 0) + 1);
  for (const item of trans) counts.set(item, (counts.get(item) ?? 0) - 1);
  const diffs: string[] = [];
  for (const [val, delta] of counts.entries()) {
    if (delta > 0) diffs.push(`${prefix}missing:${val}`);
    else if (delta < 0) diffs.push(`${prefix}added:${val}`);
  }
  return diffs;
}

function checkFieldFacts(originalText: string, translatedText: string, fieldName: string): string[] {
  const diffs: string[] = [];
  const origUrls = (originalText.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:)]+$/, "")).sort();
  const transUrls = (translatedText.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:)]+$/, "")).sort();
  diffs.push(...diffMultisets(origUrls, transUrls, `${fieldName}:url:`));

  const origTests = (originalText.match(TEST_TOKEN_RE) ?? []).sort();
  const transTests = (translatedText.match(TEST_TOKEN_RE) ?? []).sort();
  diffs.push(...diffMultisets(origTests, transTests, `${fieldName}:test:`));

  const origNums = extractNormalizedNumbers(originalText);
  const transNums = extractNormalizedNumbers(translatedText);
  diffs.push(...diffMultisets(origNums, transNums, `${fieldName}:num:`));

  const origDates = extractWrittenMonthDays(originalText);
  const transDates = extractWrittenMonthDays(translatedText);
  diffs.push(...diffMultisets(origDates, transDates, `${fieldName}:date:`));
  return diffs;
}

export function computeUniversitySourceHash(src: {
  howToApply: string | null;
  languageRequirement: string | null;
  requiredDocuments: string[];
}): string {
  return crypto.createHash("sha256").update(JSON.stringify({
    howToApply: (src.howToApply ?? "").trim(),
    languageRequirement: (src.languageRequirement ?? "").trim(),
    requiredDocuments: src.requiredDocuments.map((d) => d.trim()),
  })).digest("hex");
}

/**
 * C1: Strict bidirectional verification for URLs, uppercase test names, full number multisets,
 * written FR/EN/AR/Tunisian dates, and document counts.
 */
export function verifyTranslationPreservesFacts(
  originalText: string,
  translatedText: string,
): { ok: boolean; missing: string[] } {
  const missing = checkFieldFacts(originalText, translatedText, "text");
  return { ok: missing.length === 0, missing };
}

export function verifyStructuredTranslationFacts(
  original: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] },
  translated: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] },
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (original.requiredDocuments.length !== translated.requiredDocuments.length) {
    missing.push(`requiredDocuments:count:${original.requiredDocuments.length}->${translated.requiredDocuments.length}`);
  }
  missing.push(...checkFieldFacts(original.howToApply ?? "", translated.howToApply ?? "", "howToApply"));
  missing.push(...checkFieldFacts(original.languageRequirement ?? "", translated.languageRequirement ?? "", "languageRequirement"));
  missing.push(...checkFieldFacts(original.requiredDocuments.join("\n"), translated.requiredDocuments.join("\n"), "requiredDocuments"));
  return { ok: missing.length === 0, missing };
}
