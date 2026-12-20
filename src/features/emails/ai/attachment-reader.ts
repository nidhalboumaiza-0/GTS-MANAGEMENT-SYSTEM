import "server-only";
import type { EmailAttachmentMeta } from "../types";
import type { EmailSenderClass } from "./sender-class";

export const ALLOWED_AI_ATTACHMENT_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

export const MAX_AI_ATTACHMENTS_PER_EMAIL = 3;
export const MAX_AI_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const SHORT_BODY_THRESHOLD = 400;

const ALWAYS_BLOCKED_FILENAME_RE =
  /\b(releve bancaire|bank statement|releve|statement|rib|iban certificate|iban|passport|passeport|cin|carte identite|id card|identity|salary|salaire|fiche de paie|payslip)\b/;

const PERSONAL_BLOCKED_FILENAME_RE =
  /\b(facture|invoice|recu|receipt|releve bancaire|bank statement|releve|statement|bank|bancaire|banque|iban certificate|iban|paiement|payment|virement|attestation de virement|transfer|swift|quittance|rib|cin|carte identite|id card|identity|passport|passeport|salary|salaire|fiche de paie|payslip)\b/;

const ALLOWED_DECISION_FILENAME_RE =
  /\b(admission|acceptance|accept|decision|lettre|letter|offer|offre|convocation|interview|entretien|visa|refus|refusal|rejection|result|resultat|enrollment|inscription|pre inscription|scholarship|bourse)\b/;

const MENTIONS_ATTACHMENT_RE =
  /\b(ci[- ]?joint|en\s+piece[s]?\s+jointe[s]?|piece[s]?\s+jointe[s]?|attach(?:ed|ment)|enclosed|lettre\s+d[' ]admission|decision\s+letter|allegat[oi]|adjunt[oa]|anexo|anhang|atasat)\b/;

export interface AiAttachmentFilePart {
  type: "file";
  data: Uint8Array;
  mediaType: string;
  filename: string;
}

export interface AiAttachmentAuditMeta {
  read: Array<{ name: string; mime: string; size: number }>;
  skipped: Array<{ name: string; reason: string }>;
  senderClass?: EmailSenderClass;
  fallbackTextOnly?: boolean;
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function normalizeAttachmentFilename(name: string): string {
  const splitCamel = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  return stripAccents(splitCamel)
    .toLowerCase()
    .replace(/[_\-.\d\s]+/g, " ")
    .trim();
}

export function stripQuotedEmailText(bodyText: string | null | undefined): string {
  if (!bodyText) return "";
  const lines = bodyText.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^-{2,}\s*(?:original message|message d'origine|forwarded message|message transf[eé]r[eé])/i.test(trimmed)) break;
    if (/^(?:on .+ wrote:|le .+ a [eé]crit\s*:|am .+ schrieb|il .+ ha scritto)/i.test(trimmed)) break;
    if (trimmed.startsWith(">")) continue;
    kept.push(line);
  }
  return kept.join("\n").trim();
}

export function shouldReadEmailAttachments(bodyText: string | null | undefined): boolean {
  const clean = stripQuotedEmailText(bodyText);
  if (clean.length < SHORT_BODY_THRESHOLD) return true;
  return MENTIONS_ATTACHMENT_RE.test(stripAccents(clean).toLowerCase());
}

export function isSensitiveAttachmentFilename(name: string, senderClass: EmailSenderClass = "personal"): boolean {
  const norm = normalizeAttachmentFilename(name);
  return senderClass === "organisation"
    ? ALWAYS_BLOCKED_FILENAME_RE.test(norm)
    : PERSONAL_BLOCKED_FILENAME_RE.test(norm);
}

export function isDecisionAttachmentFilename(name: string): boolean {
  return ALLOWED_DECISION_FILENAME_RE.test(normalizeAttachmentFilename(name));
}

export function needsManualAttachmentReview(params: {
  meta: AiAttachmentAuditMeta;
  senderClass: EmailSenderClass;
  emailCategory: string | null | undefined;
}): boolean {
  if (params.meta.skipped.length === 0) return false;
  const hasPersonalSensitive =
    params.senderClass === "personal" && params.meta.skipped.some((s) => s.reason === "sensitive_filename");
  const isPaymentWithSkipped =
    params.emailCategory === "payment_requested" && params.meta.skipped.some((s) => s.reason !== "body_sufficient");
  return hasPersonalSensitive || isPaymentWithSkipped;
}

function getAttachmentSkipReason(
  att: EmailAttachmentMeta,
  senderClass: EmailSenderClass,
  selectedCount: number,
): string | null {
  const mime = att.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_AI_ATTACHMENT_MIMES.has(mime)) return "unsupported_mime";
  if (att.size > MAX_AI_ATTACHMENT_BYTES) return "too_large";
  if (isSensitiveAttachmentFilename(att.name, senderClass)) return "sensitive_filename";
  if (senderClass === "personal" && !isDecisionAttachmentFilename(att.name)) return "not_decision_document";
  return selectedCount >= MAX_AI_ATTACHMENTS_PER_EMAIL ? "max_count" : null;
}

export function selectCandidateAttachments(params: {
  attachments: EmailAttachmentMeta[];
  bodyText: string | null;
  isRestricted: boolean;
  senderClass?: EmailSenderClass;
}): { candidates: EmailAttachmentMeta[]; skipped: Array<{ name: string; reason: string }> } {
  const senderClass = params.senderClass ?? "personal";
  if (params.isRestricted) {
    return { candidates: [], skipped: params.attachments.map((a) => ({ name: a.name, reason: "restricted_email" })) };
  }
  if (params.attachments.length === 0 || !shouldReadEmailAttachments(params.bodyText)) {
    return { candidates: [], skipped: params.attachments.map((a) => ({ name: a.name, reason: "body_sufficient" })) };
  }

  const candidates: EmailAttachmentMeta[] = [];
  const skipped: Array<{ name: string; reason: string }> = [];
  for (const att of params.attachments) {
    const reason = getAttachmentSkipReason(att, senderClass, candidates.length);
    if (reason) skipped.push({ name: att.name, reason });
    else candidates.push(att);
  }
  return { candidates, skipped };
}

export async function readAllowedEmailAttachments(params: {
  attachments: EmailAttachmentMeta[];
  bodyText: string | null;
  isRestricted: boolean;
  imapUid: number | null;
  senderClass?: EmailSenderClass;
  fetcher: (imapUid: number, part: string) => Promise<Uint8Array | null>;
}): Promise<{ fileParts: AiAttachmentFilePart[]; meta: AiAttachmentAuditMeta }> {
  const senderClass = params.senderClass ?? "personal";
  const { candidates, skipped } = selectCandidateAttachments({ ...params, senderClass });
  const fileParts: AiAttachmentFilePart[] = [];
  const read: AiAttachmentAuditMeta["read"] = [];
  if (!params.imapUid || candidates.length === 0) {
    return { fileParts, meta: { read, skipped, senderClass } };
  }

  for (const att of candidates) {
    try {
      const bytes = await params.fetcher(params.imapUid, att.part);
      if (!bytes || bytes.byteLength === 0) {
        skipped.push({ name: att.name, reason: "empty_or_unavailable" });
        continue;
      }
      if (bytes.byteLength > MAX_AI_ATTACHMENT_BYTES) {
        skipped.push({ name: att.name, reason: "too_large" });
        continue;
      }
      const mediaType = att.contentType.split(";")[0]?.trim().toLowerCase() || "application/pdf";
      fileParts.push({ type: "file", data: bytes, mediaType, filename: att.name });
      read.push({ name: att.name, mime: mediaType, size: bytes.byteLength });
    } catch {
      skipped.push({ name: att.name, reason: "fetch_error" });
    }
  }
  return { fileParts, meta: { read, skipped, senderClass } };
}

export function parseAttachmentsList(raw: unknown): EmailAttachmentMeta[] {
  if (!Array.isArray(raw)) return [];
  const out: EmailAttachmentMeta[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.part !== "string" || typeof rec.name !== "string") continue;
    out.push({
      part: rec.part,
      name: rec.name,
      contentType: typeof rec.contentType === "string" ? rec.contentType : "application/octet-stream",
      size: typeof rec.size === "number" ? rec.size : 0,
    });
  }
  return out;
}

export function isFileRejectionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /(unsupported.*(?:file|media|image|pdf|content)|does not support.*(?:file|image|pdf)|invalid.*media|attachment)/i.test(msg);
}
