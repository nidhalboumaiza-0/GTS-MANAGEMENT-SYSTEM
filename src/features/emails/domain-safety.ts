/**
 * Pure email/domain classification helpers shared by server code and CLI scripts.
 * Never imports "server-only".
 */

const FREE_EMAIL_DOMAINS = new Set([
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

export function extractDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at === -1) return null;
  const domain = clean.slice(at + 1).replace(/[>\s]+$/, "");
  return domain && domain.includes(".") ? domain : null;
}

export function extractUrlHostname(url: string | null | undefined): string | null {
  if (!url) return null;
  const raw = url.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

export function isFreeOrIspDomain(domain: string | null | undefined): boolean {
  if (!domain) return true;
  const d = domain.trim().toLowerCase();
  return FREE_EMAIL_DOMAINS.has(d) || VARIANT_PROVIDER_RE.test(d);
}

export function isTunisianDomain(domain: string | null | undefined): boolean {
  return Boolean(domain && domain.trim().toLowerCase().endsWith(".tn"));
}

export function isOrganizationalDomain(domain: string | null): domain is string {
  return Boolean(domain && !isFreeOrIspDomain(domain) && !isTunisianDomain(domain));
}

export function findSharedDomains(rows: ReadonlyArray<{ id: string; emailDomains: ReadonlyArray<string> }>): Set<string> {
  const owners = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const raw of row.emailDomains) {
      const dom = raw.trim().toLowerCase().replace(/^@/, "");
      if (!dom) continue;
      const set = owners.get(dom) ?? new Set<string>();
      set.add(row.id);
      owners.set(dom, set);
    }
  }
  const shared = new Set<string>();
  for (const [dom, ids] of owners.entries()) {
    if (ids.size > 1) shared.add(dom);
  }
  return shared;
}
