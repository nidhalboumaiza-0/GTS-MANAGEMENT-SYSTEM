import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  buildContactMeta,
  isBlockedAddress,
  processBodyContacts,
  suggestContactEntry,
  suggestDomainUpdate,
  type SenderSafetyCtx,
} from "./catalog-body-contacts";
import {
  isDomainOwnedByOtherUniversity,
  isOrganizationalDomain,
  type MatchedCatalogUniversity,
} from "./catalog-university-match";
import { AI_AUTO_APPLY_THRESHOLD, type CatalogExtractionOutput } from "./schemas";

async function logCatalogAutoAiChange(params: {
  admin: SupabaseClient<Database>;
  emailId: string;
  studentId: string;
  entity: "university_contacts" | "universities";
  entityId: string;
  field: string;
  afterValue: string | { email: string; phone: string | null; office: string | null };
  changePayload: Record<string, { before: string | null; after: string | null }>;
  univ: MatchedCatalogUniversity;
  confidence: number;
  model: string;
}) {
  await Promise.all([
    params.admin.from("email_ai_changes").insert({
      email_id: params.emailId, student_id: params.studentId, entity: params.entity, entity_id: params.entityId,
      field: params.field, before_value: null, after_value: params.afterValue,
      confidence: params.confidence, model: params.model, applied_by: "ai",
    }),
    params.admin.from("activity_log").insert({
      actor_id: null, action: "email_ai_auto_applied", entity: params.entity, entity_id: params.entityId,
      student_id: params.studentId, changes: params.changePayload,
      details: { by_ai: true, email_id: params.emailId, university_id: params.univ.id, university_name: params.univ.name },
    }),
  ]);
}

async function upsertAutoContact(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  emailId: string;
  studentId: string;
  contactEmail: string;
  contactDomain: string | null;
  contactPhone: string | null;
  confidence: number;
  model: string;
  cat: CatalogExtractionOutput | null;
}) {
  const { data: existing } = await params.admin
    .from("university_contacts")
    .select("id, times_seen, office, person_name, role, phone")
    .eq("university_id", params.univ.id)
    .ilike("email", params.contactEmail)
    .maybeSingle();

  const meta = buildContactMeta(params.cat, params.contactPhone);
  if (existing) {
    await params.admin.from("university_contacts").update({
      last_seen_at: new Date().toISOString(), times_seen: existing.times_seen + 1,
      office: existing.office ?? meta.office, person_name: existing.person_name ?? meta.personName,
      role: existing.role ?? meta.role, phone: existing.phone ?? meta.phone,
    }).eq("id", existing.id);
    return;
  }

  const { data: inserted } = await params.admin.from("university_contacts").insert({
    university_id: params.univ.id, office: meta.office, person_name: meta.personName, role: meta.role,
    email: params.contactEmail, phone: params.contactPhone, email_domain: params.contactDomain,
    source_email_id: params.emailId, created_by_ai: true,
  }).select("id").single();
  if (!inserted) return;

  await logCatalogAutoAiChange({
    admin: params.admin, emailId: params.emailId, studentId: params.studentId,
    entity: "university_contacts", entityId: inserted.id, field: "created",
    afterValue: { email: params.contactEmail, phone: params.contactPhone, office: meta.office },
    changePayload: { contact: { before: null, after: params.contactEmail } },
    univ: params.univ, confidence: params.confidence, model: params.model,
  });
}

async function applyAutoSenderDomain(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  effectiveDomains: string[];
  senderDomain: string;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
}) {
  const nowIso = new Date().toISOString();
  if (params.effectiveDomains.includes(params.senderDomain)) {
    await params.admin.from("universities").update({ last_checked_at: nowIso }).eq("id", params.univ.id);
    return;
  }
  params.effectiveDomains.push(params.senderDomain);
  await params.admin.from("universities").update({ email_domains: params.effectiveDomains, last_checked_at: nowIso }).eq("id", params.univ.id);
  await logCatalogAutoAiChange({
    admin: params.admin, emailId: params.emailId, studentId: params.studentId,
    entity: "universities", entityId: params.univ.id, field: "email_domains",
    afterValue: params.senderDomain, changePayload: { email_domains: { before: null, after: params.senderDomain } },
    univ: params.univ, confidence: params.confidence, model: params.model,
  });
}

function resolveSenderPhone(cat: CatalogExtractionOutput | null, senderEmail: string): string | null {
  const phone = cat?.contactPhones[0]?.trim() || null;
  if (!phone) return null;
  const bodyEmails = cat?.contactEmails ?? [];
  const matchesSender = bodyEmails.length === 0 || bodyEmails.some((e) => e.trim().toLowerCase() === senderEmail);
  return matchesSender ? phone : null;
}

async function syncRealSender(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  senderEmail: string;
  senderDomain: string | null;
  safety: SenderSafetyCtx;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
  catalog: CatalogExtractionOutput | null;
  effectiveDomains: string[];
}): Promise<boolean> {
  if (isBlockedAddress(params.senderEmail, params.safety) || !isOrganizationalDomain(params.senderDomain)) return false;
  const dom = params.senderDomain;
  const ownedByOther = await isDomainOwnedByOtherUniversity(params.admin, params.univ.id, dom);

  if (params.confidence >= AI_AUTO_APPLY_THRESHOLD && !ownedByOther) {
    await upsertAutoContact({
      ...params, contactEmail: params.senderEmail, contactDomain: dom,
      contactPhone: resolveSenderPhone(params.catalog, params.senderEmail), cat: params.catalog,
    });
    await applyAutoSenderDomain({ ...params, senderDomain: dom });
    return true;
  }

  if (!params.effectiveDomains.includes(dom)) await suggestDomainUpdate(params.admin, params.univ, dom, params.emailId);
  const phone = params.catalog?.contactPhones[0]?.trim() || null;
  await suggestContactEntry(params.admin, params.univ.id, params.emailId, { email: params.senderEmail, ...buildContactMeta(params.catalog, phone) }, ownedByOther);
  return false;
}

export async function syncAutoContactAndDomain(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  sender: string;
  senderDomain: string | null;
  safety: SenderSafetyCtx;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
  catalog: CatalogExtractionOutput | null;
}) {
  const senderEmail = params.sender.trim().toLowerCase();
  const effectiveDomains = [...params.univ.emailDomains];
  const senderAutoApplied = await syncRealSender({ ...params, senderEmail, effectiveDomains });
  await processBodyContacts({
    ...params, effectiveDomains, senderEmail, senderAutoApplied, cat: params.catalog,
    onAutoContact: (email, domain, phone) => upsertAutoContact({ ...params, contactEmail: email, contactDomain: domain, contactPhone: phone, cat: params.catalog }),
  });
}
