import crypto from "node:crypto";

const URL_RE = /https?:\/\/[^\s)>"']+/gi;
const TEST_TOKEN_RE = /\b(TCF|TEF|IELTS|TOEFL|DELF|DALF|GMAT|GRE|SAT|ACT|CAE|CPE|C1|C2|B1|B2|A2)\b/g;

const ARABIC_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "٫": ".", "٬": ",",
};

const CURRENCY_ALIASES: Array<[RegExp, string]> = [
  [/€|\beuros?\b|\beur\b|يورو|أورو/giu, "EUR"],
  [/\$|\bdollars?\b|\busd\b|دولار/giu, "USD"],
  [/£|\bpounds?\b|\bgbp\b|جنيه/giu, "GBP"],
  [/\bchf\b|فرنك/giu, "CHF"],
  [/\btnd\b|\bdt\b|دينار/giu, "TND"],
  [/\bron\b/giu, "RON"],
];

// A10: Month regexes; "may" is matched ONLY when capitalized (May) or next to a day/year.
const MONTH_PATTERNS: Array<[string, number, boolean]> = [
  ["(?:Jan(?:uary)?|jan(?:uary)?|janvier|janv\\.?|جانفي|يناير)", 1, false],
  ["(?:Feb(?:ruary)?|feb(?:ruary)?|f[eé]vrier|f[eé]vr\\.?|فيفري|فبراير)", 2, false],
  ["(?:Mar(?:ch)?|mar(?:ch)?|mars|مارس)", 3, false],
  ["(?:Apr(?:il)?|apr(?:il)?|avril|avr\\.?|أفريل|افريل|أبريل|ابريل)", 4, false],
  ["(?:May|mai|ماي|مايو)", 5, true],
  ["(?:Jun(?:e)?|jun(?:e)?|juin|جوان|يونيو)", 6, false],
  ["(?:Jul(?:y)?|jul(?:y)?|juillet|juil\\.?|جويلية|يوليو)", 7, false],
  ["(?:Aug(?:ust)?|aug(?:ust)?|ao[uû]t|أوت|اوت|أغسطس|اغسطس)", 8, false],
  ["(?:Sep(?:t(?:ember)?)?|sep(?:t(?:ember)?)?|septembre|سبتمبر)", 9, false],
  ["(?:Oct(?:ober)?|oct(?:ober)?|octobre|أكتوبر|اكتوبر)", 10, false],
  ["(?:Nov(?:ember)?|nov(?:ember)?|novembre|نوفمبر)", 11, false],
  ["(?:Dec(?:ember)?|dec(?:ember)?|d[eé]cembre|d[eé]c\\.?|ديسمبر)", 12, false],
];

const toLatinDigits = (s: string) => s.replace(/[٠-٩٫٬]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);

function normalizeNumberString(raw: string): string {
  const s = raw.replace(/[\s\u00a0\u202f]/g, "");
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) return String(Number(s.replace(/,/g, "")));
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s)) return String(Number(s.replace(/\./g, "").replace(/,/g, ".")));
  const num = Number(s.replace(/,/g, "."));
  return Number.isFinite(num) ? String(num) : s;
}

export function extractNormalizedNumbers(text: string): string[] {
  const clean = toLatinDigits(text).replace(URL_RE, " ");
  const matches = clean.match(/\d{1,3}(?:[.,\s\u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g) ?? [];
  return matches.map(normalizeNumberString).sort();
}

function normalizeCurrencyCode(raw: string): string | null {
  for (const [re, code] of CURRENCY_ALIASES) {
    re.lastIndex = 0;
    if (re.test(raw)) return code;
  }
  return null;
}

/** A10: Extracts normalized currency+amount pairs (e.g. "100 EUR" === "100 euros" === "100 €"). */
export function extractCurrencyAmounts(text: string): string[] {
  const clean = toLatinDigits(text).replace(URL_RE, " ");
  const numSrc = "(?:\\d{1,3}(?:[.,\\s\\u00a0\\u202f]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)";
  const curSrc = "(?:€|\\$|£|euros?|eur|dollars?|usd|pounds?|gbp|chf|tnd|dt|ron|يورو|أورو|دولار|جنيه|فرنك|دينار)";
  const re = new RegExp(`(${curSrc})\\s*(${numSrc})|(${numSrc})\\s*(${curSrc})`, "giu");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null) {
    const cur = normalizeCurrencyCode(m[1] || m[4]);
    const num = normalizeNumberString(m[2] || m[3]);
    if (cur) out.push(`${num}:${cur}`);
  }
  return out.sort();
}

/** A10: Extracts standalone months (incl. "December 2026" without a day) and day+month pairs. */
export function extractWrittenMonthsAndDays(text: string): { monthDays: string[]; months: string[] } {
  const clean = toLatinDigits(text);
  const monthDays: string[] = [];
  const months: string[] = [];
  for (const [src, num, caseSensitive] of MONTH_PATTERNS) {
    const flags = caseSensitive ? "gu" : "giu";
    const dayRe = new RegExp(`(?:\\b(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(?:de\\s+|of\\s+)?${src}|${src}\\s+(\\d{1,2})(?:er|st|nd|rd|th)?\\b)`, flags);
    let m: RegExpExecArray | null;
    while ((m = dayRe.exec(clean)) !== null) {
      const day = Number(m[1] || m[2]);
      if (day >= 1 && day <= 31) monthDays.push(`${String(num).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    }
    const standaloneRe = new RegExp(`(?<![\\p{L}\\p{N}])${src}(?![\\p{L}\\p{N}])`, flags);
    const hits = clean.match(standaloneRe) ?? [];
    for (let i = 0; i < hits.length; i += 1) months.push(String(num).padStart(2, "0"));
  }
  return { monthDays: monthDays.sort(), months: months.sort() };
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
  diffs.push(...diffMultisets((originalText.match(TEST_TOKEN_RE) ?? []).sort(), (translatedText.match(TEST_TOKEN_RE) ?? []).sort(), `${fieldName}:test:`));
  diffs.push(...diffMultisets(extractNormalizedNumbers(originalText), extractNormalizedNumbers(translatedText), `${fieldName}:num:`));
  diffs.push(...diffMultisets(extractCurrencyAmounts(originalText), extractCurrencyAmounts(translatedText), `${fieldName}:cur:`));
  const od = extractWrittenMonthsAndDays(originalText);
  const td = extractWrittenMonthsAndDays(translatedText);
  diffs.push(...diffMultisets(od.monthDays, td.monthDays, `${fieldName}:date:`));
  diffs.push(...diffMultisets(od.months, td.months, `${fieldName}:month:`));
  return diffs;
}

export function computeUniversitySourceHash(src: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] }): string {
  return crypto.createHash("sha256").update(JSON.stringify({
    howToApply: (src.howToApply ?? "").trim(),
    languageRequirement: (src.languageRequirement ?? "").trim(),
    requiredDocuments: src.requiredDocuments.map((d) => d.trim()),
  })).digest("hex");
}

export function verifyTranslationPreservesFacts(originalText: string, translatedText: string): { ok: boolean; missing: string[] } {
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
