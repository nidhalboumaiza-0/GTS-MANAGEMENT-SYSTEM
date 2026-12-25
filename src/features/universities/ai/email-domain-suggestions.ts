const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "yahoo.com", "yahoo.fr", "icloud.com", "me.com", "proton.me", "protonmail.com",
  "gmx.de", "gmx.net", "web.de", "libero.it", "orange.fr", "laposte.net", "free.fr",
  "wanadoo.fr", "yandex.com", "mail.ru", "aol.com", "topnet.tn", "planet.tn", "gnet.tn",
]);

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

export function isEligibleOrgDomain(params: {
  senderEmail: string | null | undefined;
  isRestricted?: boolean;
  studentEmails?: Array<string | null | undefined>;
  knownDomains: Set<string>;
  dismissedDomains: Set<string>;
}): string | null {
  if (params.isRestricted) return null;
  const domain = extractEmailDomain(params.senderEmail);
  if (!domain || !domain.includes(".")) return null;
  if (domain.endsWith(".tn")) return null;
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return null;
  const studentSet = new Set(params.studentEmails?.map((e) => e?.trim().toLowerCase()).filter(Boolean) ?? []);
  if (params.senderEmail && studentSet.has(params.senderEmail.trim().toLowerCase())) return null;
  if (params.knownDomains.has(domain)) return null;
  if (params.dismissedDomains.has(domain)) return null;
  return domain;
}

/**
 * C3: Deduplicates eligible unknown organisation domains so only one suggestion appears per domain.
 */
export function dedupeDomainSuggestions<T extends { sender: string | null; isRestricted?: boolean }>(
  emails: T[],
  knownDomains: Set<string>,
  dismissedDomains: Set<string>,
): Array<{ domain: string; email: T }> {
  const seen = new Set<string>();
  const out: Array<{ domain: string; email: T }> = [];
  for (const email of emails) {
    const dom = isEligibleOrgDomain({ senderEmail: email.sender, isRestricted: email.isRestricted, knownDomains, dismissedDomains });
    if (!dom || seen.has(dom)) continue;
    seen.add(dom);
    out.push({ domain: dom, email });
  }
  return out;
}
