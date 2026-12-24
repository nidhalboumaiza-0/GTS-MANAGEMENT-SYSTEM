import type { ChatMessageItem, PinnedFact } from "./types";

const PASSPORT_TOKEN_RE = /\b[A-Z]{1,2}\d{6,9}\b/gi;
const LABELED_ID_RE = /((?:cin|c\.i\.n\.?|national\s*id|num[eé]ro\s*(?:de\s*)?(?:cin|passeport|identit[eé])|passport(?:\s*(?:no|number|#))?|mot\s*de\s*passe|password|mdp|بطاقة\s*التعريف|جواز\s*السفر|كلمة\s*(?:المرور|السر))\s*[:#=-]?\s*)([A-Z0-9._!@#$%^&*-]{4,32})/gi;
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi;
const PASSWORD_VALUE_RE = /((?:password|passwd|mot\s*de\s*passe|pwd|secret)\s*[:=]\s*)(\S+)/gi;

/**
 * A4: Deterministically strips passport numbers, CIN/national ID numbers, passwords, and IBANs
 * from text before saving to pinned facts or compaction summaries (never rely on prompt rules alone).
 */
export function stripSensitiveFromMemory(text: string): string {
  return text
    .replace(PASSWORD_VALUE_RE, "$1[redacted]")
    .replace(LABELED_ID_RE, "$1[redacted]")
    .replace(IBAN_RE, "[iban]")
    .replace(PASSPORT_TOKEN_RE, "[redacted]");
}

const SENSITIVE_LABEL_RE = /(passeport|passport|cin|national\s*id|identit[eé]|mot\s*de\s*passe|password|secret|iban|rib|bank|bancaire|جواز|تعريف|مرور|سر)/i;

export function isSensitivePinnedFact(fact: { label: string; value: string }): boolean {
  if (SENSITIVE_LABEL_RE.test(fact.label)) return true;
  return stripSensitiveFromMemory(fact.value) !== fact.value;
}

/**
 * Verifies an AI-proposed pinned fact literally appears verbatim in the folded messages
 * (prevents hallucinated pins) and strips any sensitive data before storing.
 */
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
