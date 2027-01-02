import type { HeaderEmailCandidates } from "./parser";

export interface MatchStudentRecord {
  id: string;
  applicationEmail: string | null;
  email: string | null;
}

export interface MatchApplicationRecord {
  id: string;
  studentId: string;
  universityId: string;
  status: string;
  appliedOn: string;
}

export interface MatchUniversityDomainRecord {
  id: string;
  emailDomains: string[];
}

export interface StudentMatchResult {
  studentId: string | null;
  matchedBy: string | null;
  applicationId: string | null;
}

const GENERIC_WEBMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.fr",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
]);

export function extractSenderDomain(sender: string): string | null {
  const at = sender.trim().toLowerCase().lastIndexOf("@");
  if (at < 0) return null;
  const domain = sender.slice(at + 1).trim();
  if (!domain || GENERIC_WEBMAIL_DOMAINS.has(domain)) return null;
  return domain;
}

function matchByField(
  headerCandidates: HeaderEmailCandidates[],
  students: MatchStudentRecord[],
  field: "applicationEmail" | "email",
): { studentId: string; matchedBy: string } | null {
  const byAddress = new Map<string, string>();
  for (const s of students) {
    const val = s[field]?.trim().toLowerCase();
    if (val && !byAddress.has(val)) byAddress.set(val, s.id);
  }
  const prefix = field === "applicationEmail" ? "application_email" : "personal_email";
  for (const item of headerCandidates) {
    for (const candidate of item.emails) {
      const hit = byAddress.get(candidate.toLowerCase());
      if (hit) return { studentId: hit, matchedBy: `${prefix}:${item.header}` };
    }
  }
  return null;
}

export function resolveMatchingApplicationId(params: {
  studentId: string;
  sender: string;
  applications: MatchApplicationRecord[];
  universities: MatchUniversityDomainRecord[];
}): string | null {
  const domain = extractSenderDomain(params.sender);
  if (!domain) return null;

  const matchingUniIds = new Set<string>();
  for (const u of params.universities) {
    const hit = u.emailDomains.some((d) => {
      const norm = d.trim().toLowerCase().replace(/^@/, "");
      return norm.length > 0 && (domain === norm || domain.endsWith(`.${norm}`));
    });
    if (hit) matchingUniIds.add(u.id);
  }
  // Shared-domain trap guard: if multiple institutions share this domain (e.g. escolas.turismodeportugal.pt,
  // medac.es, ilerna.es, cordonbleu.edu), NEVER auto-link purely from the domain — require stronger signal.
  if (matchingUniIds.size !== 1) return null;

  const studentApps = params.applications
    .filter((a) => a.studentId === params.studentId && matchingUniIds.has(a.universityId))
    .sort((a, b) => {
      const aWithdrawn = a.status === "withdrawn" ? 1 : 0;
      const bWithdrawn = b.status === "withdrawn" ? 1 : 0;
      if (aWithdrawn !== bWithdrawn) return aWithdrawn - bWithdrawn;
      return b.appliedOn.localeCompare(a.appliedOn);
    });
  return studentApps[0]?.id ?? null;
}

export function matchEmailToStudent(params: {
  headerCandidates: HeaderEmailCandidates[];
  sender: string;
  students: MatchStudentRecord[];
  applications: MatchApplicationRecord[];
  universities: MatchUniversityDomainRecord[];
}): StudentMatchResult {
  const hit =
    matchByField(params.headerCandidates, params.students, "applicationEmail") ??
    matchByField(params.headerCandidates, params.students, "email");

  if (!hit) {
    return { studentId: null, matchedBy: null, applicationId: null };
  }

  const applicationId = resolveMatchingApplicationId({
    studentId: hit.studentId,
    sender: params.sender,
    applications: params.applications,
    universities: params.universities,
  });

  return { studentId: hit.studentId, matchedBy: hit.matchedBy, applicationId };
}
