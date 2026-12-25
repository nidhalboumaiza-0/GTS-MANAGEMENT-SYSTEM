import type { ChatMessageItem, PinnedFact } from "./types";

const REF_PREFIX_RE = /(?:campus\s*france|dossier|r[eé]f[eé]rence|ref\.?|candidature|application)\s*[:#-]?\s*$/i;
const PASSPORT_TOKEN_RE = /\b[A-Z]{1,2}\d{6,9}\b/gi;
const FILLER = "(?:\\s+(?:est|c['’]est|le|la|l['’]|is|is the|number|no|num[eé]ro|n°|هو|رقم|de|du)|\\s*[:#=-])*\\s*";
const CIN_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:cin|c\\.i\\.n\\.?|national\\s*id|num[eé]ro\\s*(?:de\\s*)?identit[eé]|بطاقة\\s*التعريف)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{3,20})\\b`, "giu");
const PASSPORT_LABELED_RE = new RegExp(`((?:^|[^\\p{L}\\p{N}])(?:n°\\s*(?:de\\s*)?passeport|num[eé]ro\\s*(?:de\\s*)?passeport|passeport|passport(?:\\s*(?:no|number|#))?|جواز\\s*السفر)${FILLER})([A-Z0-9-]*\\d[A-Z0-9-]{4,20})\\b`, "giu");

const IBAN_LENGTHS: Record<string, number> = {
  TN: 24, FR: 27, DE: 22, IT: 27, ES: 24, RO: 24, CH: 21, PT: 25,
  GB: 22, BE: 16, NL: 18, LU: 20, AT: 20, MA: 28, DZ: 26, IE: 22,
};

function passesMod97(cleanUpper: string): boolean {
  const rearranged = `${cleanUpper.slice(4)}${cleanUpper.slice(0, 4)}`;
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : rearranged[i];
    for (let j = 0; j < digits.length; j += 1) remainder = (remainder * 10 + Number(digits[j])) % 97;
  }
  return remainder === 1;
}

/**
 * A11: Finds valid IBANs in ANY case (upper or lower) and even when followed by a bank name
 * ("TN59 1000 ... 8831 BIAT"). Takes EXACTLY the country length from the match start, then checks mod 97.
 */
function redactValidIbans(text: string): string {
  const startRe = /(?<![A-Za-z0-9])([A-Za-z]{2}\d{2})/g;
  let out = "";
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = startRe.exec(text)) !== null) {
    if (m.index < lastIdx) continue;
    const cc = m[1].slice(0, 2).toUpperCase();
    const expectedLen = IBAN_LENGTHS[cc];
    if (!expectedLen) continue;
    let end = m.index;
    let collected = "";
    while (end < text.length && collected.length < expectedLen) {
      const ch = text[end];
      if (/[A-Za-z0-9]/.test(ch)) collected += ch.toUpperCase();
      else if (ch !== " ") break;
      end += 1;
    }
    const nextChar = text[end];
    if (collected.length === expectedLen && (!nextChar || !/[A-Za-z0-9]/.test(nextChar)) && passesMod97(collected)) {
      out += text.slice(lastIdx, m.index) + "[iban]";
      lastIdx = end;
      startRe.lastIndex = end;
    }
  }
  return out + text.slice(lastIdx);
}

const RIB_LABELED_RE = new RegExp(`(\\b(?:rib)\\b${FILLER})(\\d(?:[\\s-]?\\d){15,25})\\b`, "gi");
const PASSWORD_ASSIGN_RE = /((?:password|passwd|mot\s*de\s*passe|mdp|pwd|secret|كلمة\s*(?:المرور|السر))\s*[:=]\s*)(\S+)/gi;
// A11: Also catches "le mot de passe c'est Abc12345" (with or without filler).
const PASSWORD_COPULA_RE = /((?:password|passwd|mot\s*de\s*passe|mdp|pwd|secret|كلمة\s*(?:المرور|السر))\s+(?:c['’]est|est|is)(?:\s+le|\s+the)?\s+)(\S*\d\S*)/gi;

function redactPassportToken(match: string, offset: number, full: string): string {
  const before = full.slice(Math.max(0, offset - 32), offset);
  return REF_PREFIX_RE.test(before) ? match : "[redacted]";
}

export function stripSensitiveFromMemory(text: string): string {
  return redactValidIbans(
    text
      .replace(PASSWORD_ASSIGN_RE, "$1[redacted]")
      .replace(PASSWORD_COPULA_RE, "$1[redacted]")
      .replace(RIB_LABELED_RE, "$1[rib]"),
  )
    .replace(CIN_LABELED_RE, "$1[redacted]")
    .replace(PASSPORT_LABELED_RE, "$1[redacted]")
    .replace(PASSPORT_TOKEN_RE, redactPassportToken);
}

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
    if (!label || value.length < 2 || isSensitivePinnedFact({ label, value }) || !corpus.includes(value.toLowerCase())) continue;
    const key = `${cand.kind}:${value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ id: `pin-${Date.now()}-${merged.length}`, label, value, kind: cand.kind });
    if (merged.length >= 25) break;
  }
  return merged;
}
