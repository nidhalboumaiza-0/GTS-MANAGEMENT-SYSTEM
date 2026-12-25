import crypto from "node:crypto";

const URL_RE = /https?:\/\/[^\s)>"']+/gi;
const TEST_TOKEN_RE = /\b(TCF|TEF|IELTS|TOEFL|DELF|DALF|GMAT|GRE|SAT|ACT|CAE|CPE|C1|C2|B1|B2|A2)\b/gi;
const AMOUNT_RE = /\b\d+(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?\s*(?:€|EUR|\$|USD|CHF|GBP|RON|TND|DT)\b/gi;
const DATE_RE = /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/g;

function normalizeToken(tok: string): string {
  return tok.replace(/\s+/g, "").replace(/,/g, ".").replace(/[.,;:]+$/, "").toLowerCase();
}

function collectCriticalTokens(source: string): {
  urls: string[];
  tests: string[];
  amounts: string[];
  dates: string[];
} {
  return {
    urls: Array.from(new Set((source.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:)]+$/, "")))),
    tests: Array.from(new Set((source.match(TEST_TOKEN_RE) ?? []).map((t) => t.toUpperCase()))),
    amounts: Array.from(new Set((source.match(AMOUNT_RE) ?? []).map(normalizeToken))),
    dates: Array.from(new Set(source.match(DATE_RE) ?? [])),
  };
}

export function computeUniversitySourceHash(src: {
  howToApply: string | null;
  languageRequirement: string | null;
  requiredDocuments: string[];
}): string {
  const payload = JSON.stringify({
    howToApply: (src.howToApply ?? "").trim(),
    languageRequirement: (src.languageRequirement ?? "").trim(),
    requiredDocuments: src.requiredDocuments.map((d) => d.trim()),
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * C5: Refuses any AI translation that altered or dropped an amount, date, URL, or test name (TCF, IELTS...).
 */
export function verifyTranslationPreservesFacts(
  originalText: string,
  translatedText: string,
): { ok: boolean; missing: string[] } {
  const orig = collectCriticalTokens(originalText);
  const normTrans = translatedText.replace(/\s+/g, "").replace(/,/g, ".").toLowerCase();
  const upperTrans = translatedText.toUpperCase();
  const missing: string[] = [];

  for (const url of orig.urls) {
    if (!translatedText.includes(url)) missing.push(url);
  }
  for (const test of orig.tests) {
    if (!new RegExp(`\\b${test}\\b`).test(upperTrans)) missing.push(test);
  }
  for (const amt of orig.amounts) {
    if (!normTrans.includes(amt)) missing.push(amt);
  }
  for (const dt of orig.dates) {
    if (!translatedText.includes(dt)) missing.push(dt);
  }
  return { ok: missing.length === 0, missing };
}
