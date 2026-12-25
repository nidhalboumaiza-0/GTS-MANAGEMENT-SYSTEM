import type { ChatMessageItem, PinnedFact } from "./types";

// A4: Keep reference numbers when preceded by agency reference labels (e.g. "Campus France TN2612345").
const REF_PREFIX_RE = /(?:campus\s*france|dossier|r[eé]f[eé]rence|ref\.?|candidature|application)\s*[:#-]?\s*$/i;

// Passport tokens require digits; skip when preceded by a reference prefix.
const PASSPORT_TOKEN_RE = /\b[A-Z]{1,2}\d{6,9}\b/gi;

// Labeled CIN / passport / ID numbers: word boundaries, optional filler words ("est", "c'est", "le", "n°", "numéro", "is", ":", "هو", "رقم"), and MUST contain digits.
const FILLER = "(?:\\s+(?:est|c['’]est|le|la|l['’]|is|is the|number|no|num[eé]ro|n°|هو|رقم|de|du)|\\s*[:#=-])*\\s*";
const CIN_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:cin|c\\.i\\.n\\.?|national\\s*id|num[eé]ro\\s*(?:de\\s*)?identit[eé]|بطاقة\\s*التعريف)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{3,20})\\b`, "giu");
const PASSPORT_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:n°\\s*passeport|num[eé]ro\\s*(?:de\\s*)?passeport|passport(?:\\s*(?:no|number|#))?|جواز\\s*السفر)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{4,20})\\b`, "giu");

// IBAN (handles internal spaces) and RIB (16-26 digits, handles spaces/dashes).
const IBAN_SPACED_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){10,30}\b/gi;
const RIB_LABELED_RE = new RegExp(`(\\b(?:rib)\\b${FILLER})(\\d(?:[\\s-]?\\d){15,25})\\b`, "gi");

// Password values only when assigned with ":" or "=" (never blocks "mot de passe oublié").
const PASSWORD_VALUE_RE = /((?:password|passwd|mot\s*de\s*passe|mdp|pwd|secret|كلمة\s*(?:المرور|السر))\s*[:=]\s*)(\S+)/gi;

function redactPassportToken(match: string, offset: number, full: string): string {
  const before = full.slice(Math.max(0, offset - 32), offset);
  if (REF_PREFIX_RE.test(before)) return match;
  return "[redacted]";
}

/**
 * A4: Deterministically strips passport numbers, CIN/national ID numbers, passwords, IBANs, and RIBs
 * while preserving agency references (e.g. "Campus France TN2612345"), normal words ("médecin", "vaccin"),
 * expiry statements ("passport valid until 2031"), and non-secret phrases ("mot de passe oublié").
 */
export function stripSensitiveFromMemory(text: string): string {
  return text
    .replace(PASSWORD_VALUE_RE, "$1[redacted]")
    .replace(RIB_LABELED_RE, "$1[rib]")
    .replace(IBAN_SPACED_RE, (m) => (m.replace(/\s+/g, "").length >= 14 && /\d{4}/.test(m.replace(/\s+/g, "")) ? "[iban]" : m))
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
