import { simpleParser, type AddressObject, type HeaderValue, type ParsedMail } from "mailparser";
import type { MessageStructureObject } from "imapflow";
import type { EmailAttachmentMeta } from "./types";

export const FORWARDING_HEADER_ORDER = [
  "delivered-to",
  "x-forwarded-for",
  "x-forwarded-to",
  "to",
  "cc",
] as const;

export type ForwardingHeaderName = (typeof FORWARDING_HEADER_ORDER)[number];

export interface HeaderEmailCandidates {
  header: ForwardingHeaderName;
  emails: string[];
}

export interface ParsedEmailPayload {
  messageId: string;
  sender: string;
  senderName: string | null;
  subject: string;
  receivedAt: string;
  bodyText: string;
  attachments: EmailAttachmentMeta[];
  headerCandidates: HeaderEmailCandidates[];
  isRestricted: boolean;
}

const EMAIL_TOKEN_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

const RESTRICTED_PATTERNS: RegExp[] = [
  // English
  /\b(verification|security|confirmation|one[- ]time|access)\s+code\b/i,
  /\botp\b/i,
  /\bpassword\s+reset\b|\breset\s+(your\s+)?password\b|\bforgot\s+password\b/i,
  /gmail\s+forwarding\s+confirmation|forwarding-noreply@google\.com/i,
  // French
  /code\s+de\s+(v[ée]rification|confirmation|s[ée]curit[ée]|accès|validation)/i,
  /mot\s+de\s+passe\s+(oubli[ée]|r[ée]initialis)/i,
  /r[ée]initialis(er|ation)\s+(?:de\s+|du\s+|d['’]\s*)?(?:votre\s+|le\s+)?mot\s+de\s+passe/i,
  /confirmation\s+de\s+transfert\s+gmail/i,
  // Arabic
  /رمز\s*(التحقق|التفعيل|التأكيد|الأمان)/,
  /كود\s*(التحقق|التفعيل|التأكيد)/,
  /إعادة\s*تعيين\s*كلمة\s*(المرور|السر)/,
  /نسيت\s*كلمة\s*(المرور|السر)/,
  /تأكيد\s*إعادة\s*التوجيه/,
];

function collectHeaderStrings(val: HeaderValue | undefined): string[] {
  if (!val) return [];
  if (typeof val === "string") return [val];
  if (Array.isArray(val)) {
    return val.map((item) => (typeof item === "string" ? item : typeof item.value === "string" ? item.value : ""));
  }
  if (typeof val === "object" && "value" in val && Array.isArray((val as AddressObject).value)) {
    return (val as AddressObject).value.map((addr) => addr.address ?? "").filter(Boolean);
  }
  return [];
}

function extractEmailsFromHeaderValue(val: HeaderValue | undefined, exclude?: string | null): string[] {
  const seen = new Set<string>();
  const skip = exclude?.trim().toLowerCase() || null;
  for (const chunk of collectHeaderStrings(val)) {
    for (const match of chunk.matchAll(EMAIL_TOKEN_RE)) {
      const addr = match[0].toLowerCase();
      if (addr && addr !== skip) seen.add(addr);
    }
  }
  return [...seen];
}

export function sanitizeEmailPlainText(rawText: string): string {
  const withoutControls = rawText.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  const withoutTrackingImages = withoutControls.replace(/\[https?:\/\/[^\]\s]+\.(?:png|jpe?g|gif|webp|svg)(?:\?[^\]\s]*)?\]/gi, "");
  return withoutTrackingImages.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function detectRestrictedEmail(params: {
  sender: string;
  subject: string;
  bodyText: string;
}): boolean {
  const haystack = `${params.sender}\n${params.subject}\n${params.bodyText.slice(0, 2000)}`;
  return RESTRICTED_PATTERNS.some((re) => re.test(haystack));
}

function leafFromNode(node: MessageStructureObject): Array<{ part: string; filename?: string; type: string; size: number }> {
  const typeLower = node.type ? node.type.toLowerCase() : "application/octet-stream";
  const isTextBody = typeLower === "text/plain" || typeLower === "text/html";
  if (!node.part || (isTextBody && node.disposition !== "attachment")) return [];
  const dispName = node.dispositionParameters ? node.dispositionParameters.filename : undefined;
  const paramName = node.parameters ? node.parameters.name : undefined;
  return [{ part: node.part, filename: dispName || paramName, type: typeLower, size: node.size || 0 }];
}

function collectLeafAttachmentParts(node?: MessageStructureObject): Array<{ part: string; filename?: string; type: string; size: number }> {
  if (!node) return [];
  if (node.childNodes && node.childNodes.length > 0) {
    return node.childNodes.flatMap((child) => collectLeafAttachmentParts(child));
  }
  return leafFromNode(node);
}

function mapAttachmentMetadata(
  parsed: ParsedMail,
  bodyStructure?: MessageStructureObject,
): EmailAttachmentMeta[] {
  const imapParts = collectLeafAttachmentParts(bodyStructure);
  return parsed.attachments.map((att, idx) => {
    const cleanName = (att.filename || `attachment-${idx + 1}`).trim();
    const matchedPart =
      imapParts.find((p) => p.filename && p.filename.toLowerCase() === cleanName.toLowerCase())?.part ??
      imapParts[idx]?.part ??
      `att-${idx + 1}`;
    return {
      name: cleanName,
      contentType: att.contentType || "application/octet-stream",
      size: att.size ?? att.content?.length ?? 0,
      part: matchedPart,
    };
  });
}

function buildFallbackMessageId(parsed: ParsedMail, sender: string, receivedAt: string): string {
  const clean = parsed.messageId?.trim();
  if (clean) return clean;
  const seed = `${sender}|${parsed.subject ?? ""}|${receivedAt}`.slice(0, 180);
  return `<generated-${Buffer.from(seed).toString("base64url").slice(0, 48)}@gts.local>`;
}

const MIN_VALID_EMAIL_MS = Date.UTC(1990, 0, 1);
const MAX_FUTURE_EMAIL_SKEW_MS = 2 * 86_400_000;

function toValidEmailDate(candidate: Date | string | null | undefined, nowMs: number): Date | null {
  if (!candidate) return null;
  const ms = candidate instanceof Date ? candidate.getTime() : Date.parse(candidate);
  if (!Number.isFinite(ms)) return null;
  if (ms < MIN_VALID_EMAIL_MS || ms > nowMs + MAX_FUTURE_EMAIL_SKEW_MS) return null;
  return new Date(ms);
}

/**
 * Resolves a safe email timestamp: prefers the header Date when valid (1990..now+2d),
 * otherwise falls back to IMAP internalDate, otherwise now.
 */
export function resolveSafeEmailDate(params: {
  headerDate?: Date | string | null;
  internalDate?: Date | string | null;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  return (
    toValidEmailDate(params.headerDate, nowMs) ??
    toValidEmailDate(params.internalDate, nowMs) ??
    now
  ).toISOString();
}

export async function parseRawEmail(params: {
  raw: Buffer | string;
  bodyStructure?: MessageStructureObject;
  agencyInboxEmail?: string | null;
  internalDate?: Date | string | null;
  now?: Date;
}): Promise<ParsedEmailPayload> {
  const parsed = await simpleParser(params.raw);
  const fromAddr = parsed.from?.value?.[0];
  const sender = (fromAddr?.address ?? "").trim().toLowerCase() || "unknown@invalid";
  const senderName = fromAddr?.name?.trim() || null;
  const subject = (parsed.subject ?? "").trim();
  const receivedAt = resolveSafeEmailDate({
    headerDate: parsed.date,
    internalDate: params.internalDate,
    now: params.now,
  });
  const bodyText = sanitizeEmailPlainText(parsed.text ?? "");
  const headerCandidates = FORWARDING_HEADER_ORDER.map((header) => ({
    header,
    emails: extractEmailsFromHeaderValue(parsed.headers.get(header), params.agencyInboxEmail),
  }));

  return {
    messageId: buildFallbackMessageId(parsed, sender, receivedAt),
    sender,
    senderName,
    subject,
    receivedAt,
    bodyText,
    attachments: mapAttachmentMetadata(parsed, params.bodyStructure),
    headerCandidates,
    isRestricted: detectRestrictedEmail({ sender, subject, bodyText }),
  };
}
