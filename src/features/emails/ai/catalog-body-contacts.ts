import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { upsertCatalogSuggestion } from "./catalog-suggestions-upsert";
import {
  extractDomain,
  isDomainOwnedByOtherUniversity,
  isOrganizationalDomain,
  type MatchedCatalogUniversity,
} from "./catalog-university-match";
import { AI_AUTO_APPLY_THRESHOLD, type CatalogExtractionOutput } from "./schemas";

export interface SenderSafetyCtx {
  blockedEmails: Set<string>;
  inboxDomain: string | null;
}

export function isBlockedAddress(email: string | null, safety: SenderSafetyCtx): boolean {
  if (!email) return true;
  const clean = email.trim().toLowerCase();
  if (safety.blockedEmails.has(clean)) return true;
  const dom = extractDomain(clean);
  return Boolean(safety.inboxDomain && dom === safety.inboxDomain);
}

export function buildContactMeta(cat: CatalogExtractionOutput | null, phone: string | null) {
  return {
    office: cat?.senderOffice ?? null,
    personName: cat?.contactPersonName ?? null,
    role: cat?.contactRole ?? null,
    phone,
  };
}

export async function suggestDomainUpdate(admin: SupabaseClient<Database>, univ: MatchedCatalogUniversity, domain: string, emailId: string) {
  const ownedByOther = await isDomainOwnedByOtherUniversity(admin, univ.id, domain);
  await upsertCatalogSuggestion(admin, {
    entityType: "university", entityId: univ.id, field: "email_domains",
    oldValue: univ.emailDomains, newValue: domain, isConflict: ownedByOther, emailId,
  });
}

export async function suggestContactEntry(
  admin: SupabaseClient<Database>,
  univId: string,
  emailId: string,
  payload: { email?: string; phone?: string | null; office?: string | null; personName?: string | null; role?: string | null },
  isConflict: boolean,
) {
  await upsertCatalogSuggestion(admin, {
    entityType: "university", entityId: univId, field: "contact", oldValue: null, newValue: payload as Json, isConflict, emailId,
  });
}

async function processBodyContactItem(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  effectiveDomains: string[];
  rawEmail: string;
  senderEmail: string;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
  cat: CatalogExtractionOutput;
  safety: SenderSafetyCtx;
  onAutoContact: (email: string, domain: string, phone: string | null) => Promise<void>;
}) {
  const clean = params.rawEmail.trim().toLowerCase();
  const dom = extractDomain(clean);
  if (!clean || clean === params.senderEmail || isBlockedAddress(clean, params.safety) || !isOrganizationalDomain(dom)) return;
  const phone = params.cat.contactPhones[0]?.trim() || null;
  const ownedByOther = await isDomainOwnedByOtherUniversity(params.admin, params.univ.id, dom);
  if (params.effectiveDomains.includes(dom) && params.confidence >= AI_AUTO_APPLY_THRESHOLD && !ownedByOther) {
    await params.onAutoContact(clean, dom, phone);
    return;
  }
  await suggestContactEntry(params.admin, params.univ.id, params.emailId, { email: clean, ...buildContactMeta(params.cat, phone) }, ownedByOther);
  if (!params.effectiveDomains.includes(dom)) await suggestDomainUpdate(params.admin, params.univ, dom, params.emailId);
}

async function suggestBodyExtras(
  admin: SupabaseClient<Database>,
  univ: MatchedCatalogUniversity,
  effectiveDomains: string[],
  senderAutoApplied: boolean,
  emailId: string,
  cat: CatalogExtractionOutput,
) {
  const bodyDom = cat.emailDomain?.trim().toLowerCase() ?? null;
  if (bodyDom && isOrganizationalDomain(bodyDom) && !effectiveDomains.includes(bodyDom)) {
    await suggestDomainUpdate(admin, univ, bodyDom, emailId);
  }
  const phone = cat.contactPhones[0]?.trim() || null;
  if (!senderAutoApplied && cat.contactEmails.length === 0 && phone) {
    await suggestContactEntry(admin, univ.id, emailId, buildContactMeta(cat, phone), false);
  }
}

export async function processBodyContacts(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  effectiveDomains: string[];
  senderEmail: string;
  senderAutoApplied: boolean;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
  cat: CatalogExtractionOutput | null;
  safety: SenderSafetyCtx;
  onAutoContact: (email: string, domain: string, phone: string | null) => Promise<void>;
}) {
  const cat = params.cat;
  if (!cat) return;
  for (const rawEmail of cat.contactEmails) {
    await processBodyContactItem({ ...params, rawEmail, cat });
  }
  await suggestBodyExtras(params.admin, params.univ, params.effectiveDomains, params.senderAutoApplied, params.emailId, cat);
}
