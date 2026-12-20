import "server-only";
import type { EmailAttachmentMeta } from "../types";

export const ALLOWED_AI_ATTACHMENT_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

export const MAX_AI_ATTACHMENTS_PER_EMAIL = 3;
export const MAX_AI_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const SHORT_BODY_THRESHOLD = 250;

const SENSITIVE_ATTACHMENT_RE =
  /\b(facture|invoice|re[cç]u|receipt|relev[eé]|bank|banque|iban|paiement|payment|virement|passport|passeport)\b/i;

const MENTIONS_ATTACHMENT_RE =
  /\b(ci[- ]?joint|pi[eè]ce[s]?\s+jointe[s]?|attach(?:ed|ment)|enclosed|lettre\s+d[' ]admission|decision\s+letter|allegat[oi]|adjunt[oa]|anhang|anexo)\b/i;

export interface AiAttachmentFilePart {
  type: "file";
  data: Uint8Array;
  mediaType: string;
  filename: string;
}

export interface AiAttachmentAuditMeta {
  read: Array<{ name: string; mime: string; size: number }>;
  skipped: Array<{ name: string; reason: string }>;
  fallbackTextOnly?: boolean;
}

export function shouldReadEmailAttachments(bodyText: string | null | undefined): boolean {
  const clean = (bodyText ?? "").trim();
  return clean.length < SHORT_BODY_THRESHOLD || MENTIONS_ATTACHMENT_RE.test(clean);
}

export function isSensitiveAttachmentIndicator(name: string, firstPageText?: string | null): boolean {
  return SENSITIVE_ATTACHMENT_RE.test(name) || Boolean(firstPageText && SENSITIVE_ATTACHMENT_RE.test(firstPageText));
}

export function selectCandidateAttachments(params: {
  attachments: EmailAttachmentMeta[];
  bodyText: string | null;
  isRestricted: boolean;
}): { candidates: EmailAttachmentMeta[]; skipped: Array<{ name: string; reason: string }> } {
  const skipped: Array<{ name: string; reason: string }> = [];
  if (params.isRestricted) {
    return { candidates: [], skipped: params.attachments.map((a) => ({ name: a.name, reason: "restricted_email" })) };
  }
  if (params.attachments.length === 0 || !shouldReadEmailAttachments(params.bodyText)) {
    return { candidates: [], skipped: params.attachments.map((a) => ({ name: a.name, reason: "body_sufficient" })) };
  }

  const candidates: EmailAttachmentMeta[] = [];
  for (const att of params.attachments) {
    const mime = att.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_AI_ATTACHMENT_MIMES.has(mime)) {
      skipped.push({ name: att.name, reason: "unsupported_mime" });
      continue;
    }
    if (att.size > MAX_AI_ATTACHMENT_BYTES) {
      skipped.push({ name: att.name, reason: "too_large" });
      continue;
    }
    if (isSensitiveAttachmentIndicator(att.name)) {
      skipped.push({ name: att.name, reason: "sensitive_filename" });
      continue;
    }
    if (candidates.length >= MAX_AI_ATTACHMENTS_PER_EMAIL) {
      skipped.push({ name: att.name, reason: "max_count" });
      continue;
    }
    candidates.push(att);
  }
  return { candidates, skipped };
}

export async function readAllowedEmailAttachments(params: {
  attachments: EmailAttachmentMeta[];
  bodyText: string | null;
  isRestricted: boolean;
  imapUid: number | null;
  fetcher: (imapUid: number, part: string) => Promise<Uint8Array | null>;
}): Promise<{ fileParts: AiAttachmentFilePart[]; meta: AiAttachmentAuditMeta }> {
  const { candidates, skipped } = selectCandidateAttachments(params);
  const fileParts: AiAttachmentFilePart[] = [];
  const read: AiAttachmentAuditMeta["read"] = [];
  if (!params.imapUid || candidates.length === 0) {
    return { fileParts, meta: { read, skipped } };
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
      const snippet = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 2048));
      if (isSensitiveAttachmentIndicator(att.name, snippet)) {
        skipped.push({ name: att.name, reason: "sensitive_content" });
        continue;
      }
      const mediaType = att.contentType.split(";")[0]?.trim().toLowerCase() || "application/pdf";
      fileParts.push({ type: "file", data: bytes, mediaType, filename: att.name });
      read.push({ name: att.name, mime: mediaType, size: bytes.byteLength });
    } catch {
      skipped.push({ name: att.name, reason: "fetch_error" });
    }
  }
  return { fileParts, meta: { read, skipped } };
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
