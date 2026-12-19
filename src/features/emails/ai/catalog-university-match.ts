import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.fr",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
]);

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

export function isOrganizationalDomain(domain: string | null): domain is string {
  return Boolean(domain && !FREE_EMAIL_DOMAINS.has(domain));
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
  if (isOrganizationalDomain(params.senderDomain)) {
    const { data: byDomain } = await params.admin.from("universities").select(selectCols).eq("is_active", true).contains("email_domains", [params.senderDomain]);
    if (byDomain && byDomain.length === 1) return mapMatchedUniversity(byDomain[0]);
  }
  const appUnivId = pickUniqueAppUniversityId(params.applications, params.defaultApplicationId, params.extractedUniversityName);
  if (!appUnivId) return null;
  const { data: u } = await params.admin.from("universities").select(selectCols).eq("id", appUnivId).eq("is_active", true).maybeSingle();
  return u ? mapMatchedUniversity(u) : null;
}
