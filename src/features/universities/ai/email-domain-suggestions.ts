const PERSONAL_PROVIDER_EXACT = new Set([
  "gmail.com", "googlemail.com", "icloud.com", "me.com", "proton.me", "protonmail.com",
  "web.de", "libero.it", "orange.fr", "laposte.net", "free.fr", "wanadoo.fr",
  "mail.ru", "aol.com", "topnet.tn", "planet.tn", "gnet.tn",
]);

// C5: Match personal mail providers across any country TLD (yahoo.*, hotmail.*, outlook.*, live.*, gmx.*, yandex.*).
const PERSONAL_PROVIDER_PREFIX_RE = /^(?:yahoo|hotmail|outlook|live|msn|gmx|yandex)\.[a-z.]+$/i;

// C5: Never suggest "Add this university" for visa centres, embassies, government bodies, social or technical mailers.
const NON_SCHOOL_DOMAIN_PATTERNS: RegExp[] = [
  /(?:^|\.)campusfrance\./i,
  /(?:^|\.)vfsglobal\./i,
  /(?:^|\.)tlscontact\./i,
  /(?:^|\.)almaviva/i,
  /(?:^|\.)capago\./i,
  /(?:^|\.)bls(?:international|spain)?\./i,
  /(?:^|\.)diplomatie\.gouv\./i,
  /(?:^|\.)gouv\.[a-z]+$/i,
  /(?:^|\.)gov(?:\.[a-z]+)?$/i,
  /(?:^|\.)admin\.ch$/i,
  /(?:^|\.)esteri\.it$/i,
  /(?:^|\.)auswaertiges-amt\.de$/i,
  /(?:^|\.)europa\.eu$/i,
  /(?:^|\.)daad\.de$/i,
  /(?:^|\.)mae\.ro$/i,
  /(?:^|\.)facebookmail\.com$/i,
  /(?:^|\.)facebook\.com$/i,
  /(?:^|\.)instagram\.com$/i,
  /(?:^|\.)linkedin\.com$/i,
  /(?:^|\.)google\.com$/i,
  /(?:^|\.)microsoft\.com$/i,
  /(?:^|\.)apple\.com$/i,
  /(?:^|\.)github\.com$/i,
  /(?:^|\.)slack\.com$/i,
  /(?:^|\.)zoom\.us$/i,
  /(?:^|\.)notion\.so$/i,
];

const NON_SCHOOL_AI_CATEGORIES = new Set(["visa_update", "other"]);

export function extractEmailDomain(raw: string | null | undefined): string | null {
  const s = raw?.trim().toLowerCase() ?? "";
  const at = s.lastIndexOf("@");
  if (at >= 0 && at < s.length - 1) return s.slice(at + 1).replace(/[^a-z0-9.-]/g, "");
  return null;
}

export function extractUrlDomain(raw: string | null | undefined): string | null {
  const s = raw?.trim() ?? "";
  if (!s) return null;
  try {
    return new URL(s.includes("://") ? s : `https://${s}`).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

export function isDomainKnownOrSubdomain(domain: string, knownDomains: Set<string>): boolean {
  const d = domain.toLowerCase();
  if (knownDomains.has(d)) return true;
  for (const known of knownDomains) {
    if (known && d.endsWith(`.${known.toLowerCase()}`)) return true;
  }
  return false;
}

export function isPersonalOrNonSchoolDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  if (d.endsWith(".tn")) return true;
  if (PERSONAL_PROVIDER_EXACT.has(d)) return true;
  if (PERSONAL_PROVIDER_PREFIX_RE.test(d)) return true;
  return NON_SCHOOL_DOMAIN_PATTERNS.some((re) => re.test(d));
}

function isStudentSender(senderEmail: string | null | undefined, studentEmails?: Array<string | null | undefined>): boolean {
  if (!senderEmail || !studentEmails?.length) return false;
  const target = senderEmail.trim().toLowerCase();
  return studentEmails.some((e) => e?.trim().toLowerCase() === target);
}

export function isEligibleOrgDomain(params: {
  senderEmail: string | null | undefined;
  isRestricted?: boolean;
  aiCategory?: string | null;
  linkedUniversityId?: string | null;
  studentEmails?: Array<string | null | undefined>;
  knownDomains: Set<string>;
  dismissedDomains: Set<string>;
}): string | null {
  if (params.isRestricted || params.linkedUniversityId) return null;
  if (params.aiCategory && NON_SCHOOL_AI_CATEGORIES.has(params.aiCategory)) return null;
  const domain = extractEmailDomain(params.senderEmail);
  if (!domain?.includes(".") || isPersonalOrNonSchoolDomain(domain)) return null;
  if (isStudentSender(params.senderEmail, params.studentEmails)) return null;
  if (isDomainKnownOrSubdomain(domain, params.knownDomains) || params.dismissedDomains.has(domain)) return null;
  return domain;
}

/**
 * Deduplicates eligible unknown organisation domains so only one suggestion appears per domain.
 */
export function dedupeDomainSuggestions<T extends { sender: string | null; isRestricted?: boolean; aiCategory?: string | null; linkedUniversityId?: string | null }>(
  emails: T[],
  knownDomains: Set<string>,
  dismissedDomains: Set<string>,
): Array<{ domain: string; email: T }> {
  const seen = new Set<string>();
  const out: Array<{ domain: string; email: T }> = [];
  for (const email of emails) {
    const dom = isEligibleOrgDomain({
      senderEmail: email.sender, isRestricted: email.isRestricted,
      aiCategory: email.aiCategory, linkedUniversityId: email.linkedUniversityId,
      knownDomains, dismissedDomains,
    });
    if (!dom || seen.has(dom)) continue;
    seen.add(dom);
    out.push({ domain: dom, email });
  }
  return out;
}
