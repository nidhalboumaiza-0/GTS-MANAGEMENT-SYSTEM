import { extractEmailDomain, extractUrlDomain } from "./email-domain-suggestions";

export interface DuplicateCandidateRow {
  id: string;
  name: string;
  countryId: string;
  websiteUrl: string | null;
  emailDomains: string[];
}

function normName(v: string): string {
  return v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nameOverlapScore(a: string, b: string): number {
  const na = normName(a);
  const nb = normName(b);
  if (!na || !nb) return 0;
  if (na === nb || na.includes(nb) || nb.includes(na)) return 1;
  const setA = new Set(na.split(" ").filter((w) => w.length > 2));
  const setB = new Set(nb.split(" ").filter((w) => w.length > 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const w of setA) if (setB.has(w)) shared += 1;
  return shared / Math.min(setA.size, setB.size);
}

/**
 * C4: Finds duplicate universities by similar name in the same country OR matching website/email domain.
 */
export function findUniversityDuplicates(
  input: { name: string; countryId?: string | null; websiteUrl?: string | null; contactEmail?: string | null; excludeId?: string | null },
  existing: DuplicateCandidateRow[],
): Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }> {
  const siteDom = extractUrlDomain(input.websiteUrl);
  const mailDom = extractEmailDomain(input.contactEmail);
  const targetDomains = new Set([siteDom, mailDom].filter(Boolean) as string[]);
  const matches: Array<{ id: string; name: string; reason: "same_domain" | "similar_name" }> = [];

  for (const row of existing) {
    if (input.excludeId && row.id === input.excludeId) continue;
    const rowDomains = new Set([
      extractUrlDomain(row.websiteUrl),
      ...row.emailDomains.map((d) => d.toLowerCase()),
    ].filter(Boolean) as string[]);
    if ([...targetDomains].some((d) => rowDomains.has(d))) {
      matches.push({ id: row.id, name: row.name, reason: "same_domain" });
      continue;
    }
    if ((!input.countryId || row.countryId === input.countryId) && nameOverlapScore(input.name, row.name) >= 0.75) {
      matches.push({ id: row.id, name: row.name, reason: "similar_name" });
    }
  }
  return matches.slice(0, 5);
}
