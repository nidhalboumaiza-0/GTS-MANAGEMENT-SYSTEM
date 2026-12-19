import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  extractDomain,
  isOrganizationalDomain,
  type MatchedCatalogUniversity,
} from "./catalog-university-match";
import type { CatalogExtractionOutput } from "./schemas";

interface UpsertContactParams {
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
}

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
      email_id: params.emailId,
      student_id: params.studentId,
      entity: params.entity,
      entity_id: params.entityId,
      field: params.field,
      before_value: null,
      after_value: params.afterValue,
      confidence: params.confidence,
      model: params.model,
      applied_by: "ai",
    }),
    params.admin.from("activity_log").insert({
      actor_id: null,
      action: "email_ai_auto_applied",
      entity: params.entity,
      entity_id: params.entityId,
      student_id: params.studentId,
      changes: params.changePayload,
      details: { by_ai: true, email_id: params.emailId, university_id: params.univ.id, university_name: params.univ.name },
    }),
  ]);
}

async function bumpExistingContact(
  admin: SupabaseClient<Database>,
  existing: { id: string; times_seen: number; office: string | null; person_name: string | null; role: string | null; phone: string | null },
  meta: { office: string | null; personName: string | null; role: string | null; phone: string | null },
) {
  await admin.from("university_contacts").update({
    last_seen_at: new Date().toISOString(),
    times_seen: existing.times_seen + 1,
    office: existing.office ?? meta.office,
    person_name: existing.person_name ?? meta.personName,
    role: existing.role ?? meta.role,
    phone: existing.phone ?? meta.phone,
  }).eq("id", existing.id);
}

async function upsertUniversityContactFromEmail(params: UpsertContactParams) {
  const { data: existing } = await params.admin
    .from("university_contacts")
    .select("id, times_seen, office, person_name, role, phone")
    .eq("university_id", params.univ.id)
    .ilike("email", params.contactEmail)
    .maybeSingle();

  const meta = {
    office: params.cat?.senderOffice ?? null,
    personName: params.cat?.contactPersonName ?? null,
    role: params.cat?.contactRole ?? null,
    phone: params.contactPhone,
  };
  if (existing) {
    await bumpExistingContact(params.admin, existing, meta);
    return;
  }

  const { data: inserted } = await params.admin.from("university_contacts").insert({
    university_id: params.univ.id,
    office: meta.office,
    person_name: meta.personName,
    role: meta.role,
    email: params.contactEmail,
    phone: params.contactPhone,
    email_domain: params.contactDomain,
    source_email_id: params.emailId,
    created_by_ai: true,
  }).select("id").single();

  if (!inserted) return;
  await logCatalogAutoAiChange({
    admin: params.admin,
    emailId: params.emailId,
    studentId: params.studentId,
    entity: "university_contacts",
    entityId: inserted.id,
    field: "created",
    afterValue: { email: params.contactEmail, phone: params.contactPhone, office: meta.office },
    changePayload: { contact: { before: null, after: params.contactEmail } },
    univ: params.univ,
    confidence: params.confidence,
    model: params.model,
  });
}

async function syncUniversityDomain(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  contactDomain: string | null;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
}) {
  const nowIso = new Date().toISOString();
  if (!params.contactDomain || params.univ.emailDomains.includes(params.contactDomain)) {
    await params.admin.from("universities").update({ last_checked_at: nowIso }).eq("id", params.univ.id);
    return;
  }
  const updatedDomains = [...params.univ.emailDomains, params.contactDomain];
  await params.admin.from("universities").update({ email_domains: updatedDomains, last_checked_at: nowIso }).eq("id", params.univ.id);
  await logCatalogAutoAiChange({
    admin: params.admin,
    emailId: params.emailId,
    studentId: params.studentId,
    entity: "universities",
    entityId: params.univ.id,
    field: "email_domains",
    afterValue: params.contactDomain,
    changePayload: { email_domains: { before: null, after: params.contactDomain } },
    univ: params.univ,
    confidence: params.confidence,
    model: params.model,
  });
}

export async function syncAutoContactAndDomain(params: {
  admin: SupabaseClient<Database>;
  univ: MatchedCatalogUniversity;
  sender: string;
  senderDomain: string | null;
  emailId: string;
  studentId: string;
  confidence: number;
  model: string;
  catalog: CatalogExtractionOutput | null;
}) {
  const cat = params.catalog;
  const senderFallback = isOrganizationalDomain(params.senderDomain) ? params.sender.trim().toLowerCase() : null;
  const contactEmail = cat?.contactEmails.find((e) => isOrganizationalDomain(extractDomain(e))) ?? senderFallback;
  const extractedDom = extractDomain(contactEmail);
  const contactDomain = extractedDom ?? (isOrganizationalDomain(params.senderDomain) ? params.senderDomain : null);
  const contactPhone = cat?.contactPhones[0]?.trim() || null;

  if (contactEmail) {
    await upsertUniversityContactFromEmail({
      admin: params.admin,
      univ: params.univ,
      emailId: params.emailId,
      studentId: params.studentId,
      contactEmail,
      contactDomain,
      contactPhone,
      confidence: params.confidence,
      model: params.model,
      cat,
    });
  }
  await syncUniversityDomain({
    admin: params.admin,
    univ: params.univ,
    contactDomain,
    emailId: params.emailId,
    studentId: params.studentId,
    confidence: params.confidence,
    model: params.model,
  });
}
