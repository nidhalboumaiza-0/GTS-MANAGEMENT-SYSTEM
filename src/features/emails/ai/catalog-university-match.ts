import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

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
const staffEmailCache = new WeakMap<object, Set<string>>();

export interface MatchedCatalogUniversity {
  id: string;
  name: string;
  countryId: string;
  emailDomains: string[];
  applicationUrl: string | null;
  languageRequirement: string | null;
  defaultFeeAmount: number | null;
  feeCurrency: string | null;
}

export function extractDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at === -1) return null;
  const domain = clean.slice(at + 1).replace(/[>\s]+$/, "");
  return domain && domain.includes(".") ? domain : null;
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

function mapMatchedUniversity(u: {
  id: string;
  name: string;
  country_id: string;
  email_domains: string[] | null;
  application_url: string | null;
  language_requirement: string | null;
  default_fee_amount: number | null;
  fee_currency: string | null;
}): MatchedCatalogUniversity {
  return {
    id: u.id,
    name: u.name,
    countryId: u.country_id,
    emailDomains: u.email_domains ?? [],
    applicationUrl: u.application_url,
    languageRequirement: u.language_requirement,
    defaultFeeAmount: u.default_fee_amount,
    feeCurrency: u.fee_currency,
  };
}

function pickUniqueAppUniversityId(
  applications: Array<{ id: string; universityId: string; universityName: string }>,
  defaultApplicationId: string | null,
  extractedUniversityName: string | null,
): string | null {
  if (defaultApplicationId) {
    const app = applications.find((a) => a.id === defaultApplicationId);
    if (app) return app.universityId;
  }
  const needle = extractedUniversityName?.trim().toLowerCase() ?? "";
  if (needle) {
    const matches = applications.filter((a) => {
      const uni = a.universityName.toLowerCase();
      return uni.includes(needle) || needle.includes(uni);
    });
    if (matches.length === 1) return matches[0].universityId;
    if (matches.length > 1) return null;
  }
  const uniqueUnivIds = [...new Set(applications.map((a) => a.universityId))];
  return uniqueUnivIds.length === 1 ? uniqueUnivIds[0] : null;
}

export async function resolveMatchedUniversity(params: {
  admin: SupabaseClient<Database>;
  senderDomain: string | null;
  applications: Array<{ id: string; universityId: string; universityName: string }>;
  defaultApplicationId: string | null;
  extractedUniversityName: string | null;
}): Promise<MatchedCatalogUniversity | null> {
  const selectCols = "id, name, country_id, email_domains, application_url, language_requirement, default_fee_amount, fee_currency";
  const appUnivId = pickUniqueAppUniversityId(params.applications, params.defaultApplicationId, params.extractedUniversityName);
  if (appUnivId) {
    const { data: u } = await params.admin.from("universities").select(selectCols).eq("id", appUnivId).eq("is_active", true).maybeSingle();
    if (u) return mapMatchedUniversity(u);
  }
  if (isOrganizationalDomain(params.senderDomain)) {
    const { data: byDomain } = await params.admin.from("universities").select(selectCols).eq("is_active", true).contains("email_domains", [params.senderDomain]);
    if (byDomain && byDomain.length === 1) return mapMatchedUniversity(byDomain[0]);
  }
  return null;
}

export async function isDomainOwnedByOtherUniversity(
  admin: SupabaseClient<Database>,
  universityId: string,
  domain: string,
): Promise<boolean> {
  const { data } = await admin.from("universities").select("id").contains("email_domains", [domain]);
  return (data ?? []).some((u) => u.id !== universityId);
}

async function getCachedStaffEmails(admin: SupabaseClient<Database>): Promise<Set<string>> {
  const cached = staffEmailCache.get(admin);
  if (cached) return cached;
  const emails = new Set<string>();
  try {
    const listUsers = (admin as { auth?: { admin?: { listUsers?: (p: { perPage: number }) => Promise<{ data?: { users?: Array<{ email?: string }> } }> } } }).auth?.admin?.listUsers;
    if (listUsers) {
      const { data } = await listUsers.call(admin.auth.admin, { perPage: 200 });
      for (const u of data?.users ?? []) if (u.email) emails.add(u.email.trim().toLowerCase());
    }
  } catch { /* ignore auth lookup failure in mocks */ }
  staffEmailCache.set(admin, emails);
  return emails;
}

async function collectStudentBlockedEmails(admin: SupabaseClient<Database>, studentId: string, blocked: Set<string>) {
  try {
    const { data: stu } = await admin.from("students").select("email, application_email").eq("id", studentId).maybeSingle();
    if (stu?.email) blocked.add(stu.email.trim().toLowerCase());
    if (stu?.application_email) blocked.add(stu.application_email.trim().toLowerCase());
  } catch { /* skip in partial unit mocks */ }
}

export async function loadBlockedSenderContext(params: {
  admin: SupabaseClient<Database>;
  studentId: string;
  extraBlockedEmails?: string[];
  env?: Record<string, string | undefined>;
}): Promise<{ blockedEmails: Set<string>; inboxDomain: string | null }> {
  const blockedEmails = new Set<string>();
  for (const e of params.extraBlockedEmails ?? []) {
    const clean = e.trim().toLowerCase();
    if (clean) blockedEmails.add(clean);
  }
  const rawInbox = (params.env?.INBOX_EMAIL ?? process.env.INBOX_EMAIL ?? "").trim().toLowerCase();
  if (rawInbox) blockedEmails.add(rawInbox);
  await collectStudentBlockedEmails(params.admin, params.studentId, blockedEmails);
  const staff = await getCachedStaffEmails(params.admin);
  for (const s of staff) blockedEmails.add(s);
  return { blockedEmails, inboxDomain: extractDomain(rawInbox) };
}
