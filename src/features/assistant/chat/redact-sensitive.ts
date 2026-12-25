import type { ChatMessageItem, PinnedFact } from "./types";

// Keep reference numbers when preceded by agency reference labels (e.g. "Campus France TN2612345").
const REF_PREFIX_RE = /(?:campus\s*france|dossier|r[eé]f[eé]rence|ref\.?|candidature|application)\s*[:#-]?\s*$/i;

// Passport tokens require digits; skip when preceded by a reference prefix.
const PASSPORT_TOKEN_RE = /\b[A-Z]{1,2}\d{6,9}\b/gi;

// Labeled CIN / passport / ID numbers: word boundaries, optional filler words, MUST contain digits.
const FILLER = "(?:\\s+(?:est|c['’]est|le|la|l['’]|is|is the|number|no|num[eé]ro|n°|هو|رقم|de|du)|\\s*[:#=-])*\\s*";
const CIN_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:cin|c\\.i\\.n\\.?|national\\s*id|num[eé]ro\\s*(?:de\\s*)?identit[eé]|بطاقة\\s*التعريف)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{3,20})\\b`, "giu");
const PASSPORT_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:n°\\s*(?:de\\s*)?passeport|num[eé]ro\\s*(?:de\\s*)?passeport|passeport|passport(?:\\s*(?:no|number|#))?|جواز\\s*السفر)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{4,20})\\b`, "giu");

// B1: Uppercase-only IBAN candidate groups (never swallows lowercase words after TN2612345), verified by country length + mod 97.
const IBAN_CANDIDATE_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{2,4}){2,8}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const IBAN_LENGTHS: Record<string, number> = {
  TN: 24, FR: 27, DE: 22, IT: 27, ES: 24, RO: 24, CH: 21, PT: 25,
  GB: 22, BE: 16, NL: 18, LU: 20, AT: 20, MA: 28, DZ: 26, IE: 22,
};

function isValidIban(raw: string): boolean {
  const clean = raw.replace(/\s+/g, "");
  const expected = IBAN_LENGTHS[clean.slice(0, 2)];
  if (expected ? clean.length !== expected : clean.length < 15 || clean.length > 34) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(clean)) return false;
  const rearranged = `${clean.slice(4)}${clean.slice(0, 4)}`;
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : rearranged[i];
    for (let j = 0; j < digits.length; j += 1) {
      remainder = (remainder * 10 + Number(digits[j])) % 97;
    }
  }
  return remainder === 1;
}

const RIB_LABELED_RE = new RegExp(`(\\b(?:rib)\\b${FILLER})(\\d(?:[\\s-]?\\d){15,25})\\b`, "gi");

// B2: Matches password assignments with ":", "=", OR "est" / "is" (value must contain a digit or symbol so "mot de passe oublié" stays untouched).
const PASSWORD_ASSIGN_RE = /((?:password|passwd|mot\s*de\s*passe|mdp|pwd|secret|كلمة\s*(?:المرور|السر))\s*[:=]\s*)(\S+)/gi;
const PASSWORD_COPULA_RE = /((?:password|passwd|mot\s*de\s*passe|mdp|pwd|secret|كلمة\s*(?:المرور|السر))\s+(?:est|is)(?:\s+le|\s+the)?\s+)(\S*\d\S*)/gi;

function redactPassportToken(match: string, offset: number, full: string): string {
  const before = full.slice(Math.max(0, offset - 32), offset);
  if (REF_PREFIX_RE.test(before)) return match;
  return "[redacted]";
}

/**
 * Strips passport numbers, CIN/national ID numbers, passwords, valid mod-97 IBANs, and RIBs
 * while preserving agency references (e.g. "Campus France TN2612345 pour Nour Demo Ben Ali"),
 * normal words ("médecin", "vaccin"), expiry statements ("passport valid until 2031"),
 * and non-secret phrases ("mot de passe oublié").
 */
export function stripSensitiveFromMemory(text: string): string {
  return text
    .replace(PASSWORD_ASSIGN_RE, "$1[redacted]")
    .replace(PASSWORD_COPULA_RE, "$1[redacted]")
    .replace(RIB_LABELED_RE, "$1[rib]")
    .replace(IBAN_CANDIDATE_RE, (m) => (isValidIban(m) ? "[iban]" : m))
    .replace(CIN_LABELED_RE, "$1[redacted]")
    .replace(PASSPORT_LABELED_RE, "$1[redacted]")
    .replace(PASSPORT_TOKEN_RE, redactPassportToken);
}

// Word-bounded label regex so "Médecin" or "Distribution" are NEVER blocked as containing "cin"/"rib"!
const SENSITIVE_LABEL_RE = /\b(passeport|passport|cin|national\s*id|mot\s*de\s*passe|password|secret|iban|rib|bank\s*statement|relev[eé]\s*bancaire)\b|(جواز\s*السفر|بطاقة\s*التعريف|كلمة\s*(?:المرور|السر))/i;

export function isSensitivePinnedFact(fact: { label: string; value: string }): boolean {
  if (SENSITIVE_LABEL_RE.test(fact.label)) return true;
  return stripSensitiveFromMemory(fact.value) !== fact.value;
}

export function filterAndVerifyProposedPins(
  proposed: Array<{ label: string; value: string; kind: PinnedFact["kind"] }>,
  foldedMessages: ChatMessageItem[],
  existing: PinnedFact[],
): PinnedFact[] {
  const corpus = foldedMessages.map((m) => m.content).join("\n").toLowerCase();
  const seen = new Set(existing.map((f) => `${f.kind}:${f.value.trim().toLowerCase()}`));
  const merged = [...existing];
  for (const cand of proposed) {
    const label = cand.label.trim().slice(0, 80);
    const value = cand.value.trim().slice(0, 240);
    if (!label || value.length < 2) continue;
    if (isSensitivePinnedFact({ label, value })) continue;
    if (!corpus.includes(value.toLowerCase())) continue;
    const key = `${cand.kind}:${value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ id: `pin-${Date.now()}-${merged.length}`, label, value, kind: cand.kind });
    if (merged.length >= 25) break;
  }
  return merged;
}
