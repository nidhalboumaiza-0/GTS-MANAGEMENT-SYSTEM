import crypto from "node:crypto";

const LABELED_PASSPORT_RE =
  /\b(passeport|passport|passaporto|pasaporte)\s*(?:n[°o.]?|#|:|-|\s)\s*([A-Z]{0,2}\s?\d{5,9}[A-Z]?)\b/gi;
const RAW_PASSPORT_RE = /\b[A-Z]{1,2}\d{6,9}\b/gi;
const LABELED_REF_RE =
  /\b(r[eé]f(?:[eé]rence)?|dossier|appointment|rdv|confirmation|application\s*(?:id|no|number|#))\s*(?:n[°o.]?|#|:|-|\s)\s*([A-Z0-9][A-Z0-9/_-]{4,24})\b/gi;
const CODE_REF_RE = /\b[A-Z]{2,6}-\d{3,}[A-Z0-9-]*\b/g;

export interface RedactedMatchInput {
  redactedText: string;
  passportTokens: string[];
  passportHashes: string[];
  refTokens: string[];
}

export function normalizePassportForMatch(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashPassportForMatch(raw: string | null | undefined): string | null {
  const norm = normalizePassportForMatch(raw);
  if (norm.length < 5) return null;
  return crypto.createHash("sha256").update(norm).digest("hex");
}

export function maskPassportsInText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(LABELED_PASSPORT_RE, (_m, label: string) => `${label}: [passport]`)
    .replace(RAW_PASSPORT_RE, "[passport]");
}

export function redactIdentifiersForAi(text: string | null | undefined): RedactedMatchInput {
  const passportSet = new Set<string>();
  const refSet = new Set<string>();
  let redacted = text ?? "";

  redacted = redacted.replace(LABELED_PASSPORT_RE, (_m, label: string, val: string) => {
    const norm = normalizePassportForMatch(val);
    if (norm.length >= 5 && /\d/.test(norm)) {
      passportSet.add(norm);
      return `${label}: [passport]`;
    }
    return _m;
  });
  redacted = redacted.replace(RAW_PASSPORT_RE, (val) => {
    const norm = normalizePassportForMatch(val);
    if (norm.length >= 6) {
      passportSet.add(norm);
      return "[passport]";
    }
    return val;
  });
  redacted = redacted.replace(LABELED_REF_RE, (_m, label: string, val: string) => {
    const norm = normalizePassportForMatch(val);
    if (norm.length >= 6 && /\d/.test(norm)) {
      refSet.add(norm);
      return `${label}: [ref]`;
    }
    return _m;
  });
  redacted = redacted.replace(CODE_REF_RE, (val) => {
    const norm = normalizePassportForMatch(val);
    if (norm.length >= 6 && /\d/.test(norm)) {
      refSet.add(norm);
      return "[ref]";
    }
    return val;
  });

  const passportTokens = [...passportSet];
  const passportHashes = passportTokens
    .map((p) => hashPassportForMatch(p))
    .filter((h): h is string => Boolean(h));
  return { redactedText: redacted, passportTokens, passportHashes, refTokens: [...refSet] };
}
