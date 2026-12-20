export type EmailSenderClass = "organisation" | "personal";

export const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "gmx.de",
  "gmx.net",
  "web.de",
  "libero.it",
  "orange.fr",
  "laposte.net",
  "free.fr",
  "wanadoo.fr",
  "yandex.com",
  "yandex.ru",
  "mail.ru",
  "aol.com",
  "topnet.tn",
  "planet.tn",
  "gnet.tn",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
]);

const VARIANT_PROVIDER_RE = /^(yahoo|hotmail|outlook|live)\.[a-z]{2,4}(\.[a-z]{2,3})?$/;

const KNOWN_ORGANISATION_DOMAINS = new Set([
  "campusfrance.org",
  "vfsglobal.com",
  "tlscontact.com",
  "daad.de",
  "uni-assist.de",
  "diplomatie.gouv.fr",
  "esteri.it",
  "universitaly.it",
]);

const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/gi;

export function extractSenderDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at === -1) return null;
  const domain = clean.slice(at + 1).replace(/[>\s]+$/, "");
  return domain && domain.includes(".") ? domain : null;
}

export function isFreeOrIspProvider(domain: string | null | undefined): boolean {
  if (!domain) return true;
  const d = domain.trim().toLowerCase();
  return FREE_EMAIL_DOMAINS.has(d) || VARIANT_PROVIDER_RE.test(d);
}

export function isTunisianPersonalDomain(domain: string | null | undefined): boolean {
  return Boolean(domain && domain.trim().toLowerCase().endsWith(".tn"));
}

function matchesKnownDomain(domain: string, knownDomains: string[]): boolean {
  for (const raw of knownDomains) {
    const k = raw.trim().toLowerCase();
    if (k && (domain === k || domain.endsWith(`.${k}`))) return true;
  }
  return false;
}

function isBlockedSenderEmail(
  cleanSender: string,
  studentEmails?: Array<string | null | undefined>,
  staffEmails?: Array<string | null | undefined>,
): boolean {
  const blocked = new Set(
    [...(studentEmails ?? []), ...(staffEmails ?? [])]
      .map((e) => e?.trim().toLowerCase())
      .filter((e): e is string => Boolean(e)),
  );
  return blocked.has(cleanSender);
}

function isInboxOrPersonalDomain(domain: string, inboxDomain?: string | null): boolean {
  const inboxDom = inboxDomain?.trim().toLowerCase() || null;
  if (inboxDom && (domain === inboxDom || domain.endsWith(`.${inboxDom}`))) return true;
  return isFreeOrIspProvider(domain) || isTunisianPersonalDomain(domain);
}

export function classifyEmailSender(params: {
  sender: string | null | undefined;
  studentEmails?: Array<string | null | undefined>;
  staffEmails?: Array<string | null | undefined>;
  inboxDomain?: string | null;
  knownUniversityDomains?: string[];
}): EmailSenderClass {
  const clean = params.sender?.trim().toLowerCase() ?? "";
  if (!clean || isBlockedSenderEmail(clean, params.studentEmails, params.staffEmails)) return "personal";

  const domain = extractSenderDomain(clean);
  if (!domain || isInboxOrPersonalDomain(domain, params.inboxDomain)) return "personal";

  // Any non-personal, non-free/ISP, non-*.tn, non-blocked domain is treated as an organisation sender.
  const known = [...KNOWN_ORGANISATION_DOMAINS, ...(params.knownUniversityDomains ?? [])];
  if (matchesKnownDomain(domain, known)) return "organisation";
  return "organisation";
}

export function maskIban(raw: string): string {
  const compact = raw.replace(/\s+/g, "").toUpperCase();
  if (compact.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, compact.length - 4))}${compact.slice(-4)}`;
}

export function maskIbansInText(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(IBAN_RE, (match) => {
    const compact = match.replace(/\s+/g, "");
    if (compact.length < 15 || compact.length > 34) return match;
    return maskIban(compact);
  });
}
