import "server-only";
import type { StaffSession } from "@/lib/auth";
import type { Json } from "@/lib/supabase/database.types";
import type { CatalogSuggestionEntityType } from "./catalog-types";

export interface SuggestionApplyResult {
  ok: boolean;
  revalidateUniversityId?: string;
}

function asFeeObject(v: unknown): { amount: number; currency: string; is_free: boolean } | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.amount !== "number" || typeof o.currency !== "string") return null;
  return { amount: o.amount, currency: o.currency, is_free: Boolean(o.is_free ?? o.amount === 0) };
}

function mergeStringArray(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing.map((s) => s.trim().toLowerCase()));
  const out = [...existing];
  for (const item of incoming) {
    const clean = item.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

async function applyUniversityRequiredDocs(
  supabase: StaffSession["supabase"],
  entityId: string,
  newValue: unknown,
  nowIso: string,
): Promise<SuggestionApplyResult> {
  if (!Array.isArray(newValue)) return { ok: false };
  const { data: u } = await supabase.from("universities").select("required_documents").eq("id", entityId).maybeSingle();
  const cur = (u?.required_documents ?? {}) as { licence?: string[]; master?: string[]; doctorate?: string[] };
  const docs = newValue.filter((x): x is string => typeof x === "string");
  const nextDocs = { licence: cur.licence ?? [], master: mergeStringArray(cur.master ?? [], docs), doctorate: cur.doctorate ?? [] };
  const { error } = await supabase.from("universities").update({ required_documents: nextDocs as NonNullable<Json>, last_checked_at: nowIso }).eq("id", entityId);
  return { ok: !error, revalidateUniversityId: entityId };
}

async function applyUniversityDeadline(
  supabase: StaffSession["supabase"],
  entityId: string,
  newValue: unknown,
  nowIso: string,
): Promise<SuggestionApplyResult> {
  if (!newValue || typeof newValue !== "object") return { ok: false };
  const dl = newValue as { label?: string | null; date?: string };
  const line = dl.label ? `${dl.label}: ${dl.date ?? ""}` : (dl.date ?? "");
  const { data: u } = await supabase.from("universities").select("notes").eq("id", entityId).maybeSingle();
  const nextNotes = [u?.notes?.trim(), line ? `[Deadline] ${line}` : ""].filter(Boolean).join("\n");
  const { error } = await supabase.from("universities").update({ notes: nextNotes || null, last_checked_at: nowIso }).eq("id", entityId);
  return { ok: !error, revalidateUniversityId: entityId };
}

async function applyUniversityDocsAndDeadline(
  supabase: StaffSession["supabase"],
  entityId: string,
  field: string,
  newValue: unknown,
  nowIso: string,
): Promise<SuggestionApplyResult> {
  if (field === "required_documents") return applyUniversityRequiredDocs(supabase, entityId, newValue, nowIso);
  if (field === "deadline") return applyUniversityDeadline(supabase, entityId, newValue, nowIso);
  return { ok: false };
}

async function applyUniversityNewProgram(
  supabase: StaffSession["supabase"],
  entityId: string,
  newValue: unknown,
): Promise<SuggestionApplyResult> {
  if (!newValue || typeof newValue !== "object") return { ok: false };
  const name = String((newValue as { name?: unknown }).name ?? "").trim();
  if (!name) return { ok: false };
  const { data: existing } = await supabase.from("university_programs").select("id").eq("university_id", entityId).ilike("name", name).limit(1);
  if (existing && existing.length > 0) return { ok: true, revalidateUniversityId: entityId };
  const { error } = await supabase.from("university_programs").insert({ university_id: entityId, name, is_active: true });
  return { ok: !error, revalidateUniversityId: entityId };
}

async function applyUniversityEmailDomain(
  supabase: StaffSession["supabase"],
  entityId: string,
  newValue: unknown,
  nowIso: string,
): Promise<SuggestionApplyResult> {
  if (typeof newValue !== "string" || !newValue.trim()) return { ok: false };
  const cleanDom = newValue.trim().toLowerCase();
  const { data: u } = await supabase.from("universities").select("email_domains").eq("id", entityId).maybeSingle();
  const nextDomains = mergeStringArray(u?.email_domains ?? [], [cleanDom]);
  const { error } = await supabase.from("universities").update({ email_domains: nextDomains, last_checked_at: nowIso }).eq("id", entityId);
  return { ok: !error, revalidateUniversityId: entityId };
}

function cleanOptStr(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function parseContactSuggestionInput(newValue: unknown) {
  if (!newValue || typeof newValue !== "object" || Array.isArray(newValue)) return null;
  const v = newValue as Record<string, unknown>;
  const email = cleanOptStr(v.email)?.toLowerCase() ?? null;
  const phone = cleanOptStr(v.phone);
  if (!email && !phone) return null;
  const at = email?.indexOf("@") ?? -1;
  return {
    email,
    phone,
    office: cleanOptStr(v.office),
    person_name: cleanOptStr(v.personName),
    role: cleanOptStr(v.role),
    email_domain: email && at !== -1 ? email.slice(at + 1) : null,
  };
}

async function applyUniversityContact(
  supabase: StaffSession["supabase"],
  entityId: string,
  newValue: unknown,
  sourceEmailId: string | null,
): Promise<SuggestionApplyResult> {
  const parsed = parseContactSuggestionInput(newValue);
  if (!parsed) return { ok: false };
  if (parsed.email) {
    const { data: existing } = await supabase.from("university_contacts").select("id").eq("university_id", entityId).ilike("email", parsed.email).maybeSingle();
    if (existing) {
      const { error } = await supabase.from("university_contacts").update({
        last_seen_at: new Date().toISOString(),
        phone: parsed.phone ?? undefined,
        office: parsed.office ?? undefined,
        person_name: parsed.person_name ?? undefined,
        role: parsed.role ?? undefined,
      }).eq("id", existing.id);
      return { ok: !error, revalidateUniversityId: entityId };
    }
  }
  const { error } = await supabase.from("university_contacts").insert({
    ...parsed, university_id: entityId, source_email_id: sourceEmailId, created_by_ai: false,
  });
  return { ok: !error, revalidateUniversityId: entityId };
}

async function applyUniversitySuggestion(
  supabase: StaffSession["supabase"],
  entityId: string,
  field: string,
  newValue: unknown,
  sourceEmailId: string | null,
): Promise<SuggestionApplyResult> {
  const nowIso = new Date().toISOString();
  if (field === "default_fee") {
    const fee = asFeeObject(newValue);
    if (!fee) return { ok: false };
    const { error } = await supabase.from("universities").update({ default_fee_amount: fee.amount, fee_currency: fee.currency, is_free: fee.is_free, last_checked_at: nowIso }).eq("id", entityId);
    return { ok: !error, revalidateUniversityId: entityId };
  }
  if (field === "application_url" && typeof newValue === "string") {
    const { error } = await supabase.from("universities").update({ application_url: newValue, last_checked_at: nowIso }).eq("id", entityId);
    return { ok: !error, revalidateUniversityId: entityId };
  }
  if (field === "language_requirement" && typeof newValue === "string") {
    const { error } = await supabase.from("universities").update({ language_requirement: newValue, last_checked_at: nowIso }).eq("id", entityId);
    return { ok: !error, revalidateUniversityId: entityId };
  }
  if (field === "email_domains") return applyUniversityEmailDomain(supabase, entityId, newValue, nowIso);
  if (field === "contact") return applyUniversityContact(supabase, entityId, newValue, sourceEmailId);
  if (field === "new_program") return applyUniversityNewProgram(supabase, entityId, newValue);
  return applyUniversityDocsAndDeadline(supabase, entityId, field, newValue, nowIso);
}

async function applyProgramSuggestion(
  supabase: StaffSession["supabase"],
  entityId: string,
  field: string,
  newValue: unknown,
): Promise<SuggestionApplyResult> {
  if (field !== "fee") return { ok: false };
  const fee = asFeeObject(newValue);
  if (!fee) return { ok: false };
  const { data: updated, error } = await supabase.from("university_programs").update({ fee_amount: fee.amount, fee_currency: fee.currency, is_free: fee.is_free }).eq("id", entityId).select("university_id").single();
  if (error || !updated) return { ok: false };
  await supabase.from("universities").update({ last_checked_at: new Date().toISOString() }).eq("id", updated.university_id);
  return { ok: true, revalidateUniversityId: updated.university_id };
}

async function applyScholarshipSuggestion(
  supabase: StaffSession["supabase"],
  entityId: string,
  field: string,
  newValue: unknown,
): Promise<SuggestionApplyResult> {
  const nowIso = new Date().toISOString();
  if (field === "required_documents" && Array.isArray(newValue)) {
    const { data: sch } = await supabase.from("scholarships").select("raw_required_documents").eq("id", entityId).maybeSingle();
    const cur = Array.isArray(sch?.raw_required_documents) ? (sch.raw_required_documents as Json[]) : [];
    const curNames = new Set(cur.map((d) => (typeof d === "string" ? d : String((d as { name?: unknown }).name ?? "")).toLowerCase()));
    const additions = newValue.filter((x): x is string => typeof x === "string" && !curNames.has(x.toLowerCase())).map((name) => ({ name, translationRequired: false }));
    const { error } = await supabase.from("scholarships").update({ raw_required_documents: [...cur, ...additions] as NonNullable<Json>, last_checked_at: nowIso }).eq("id", entityId);
    return { ok: !error };
  }
  if (typeof newValue !== "string") return { ok: false };
  const patch =
    field === "deadline_text" ? { deadline_text: newValue, last_checked_at: nowIso }
    : field === "url" ? { url: newValue, last_checked_at: nowIso }
    : field === "amount_text" ? { amount_text: newValue, last_checked_at: nowIso }
    : null;
  if (!patch) return { ok: false };
  const { error } = await supabase.from("scholarships").update(patch).eq("id", entityId);
  return { ok: !error };
}

async function applyVisaSuggestion(
  supabase: StaffSession["supabase"],
  entityId: string,
  field: string,
  newValue: unknown,
): Promise<SuggestionApplyResult> {
  if (typeof newValue !== "string") return { ok: false };
  const nowIso = new Date().toISOString();
  const patch =
    field === "visa_fee" ? { visa_fee: newValue, last_checked_at: nowIso }
    : field === "financial_requirement" ? { financial_requirement: newValue, last_checked_at: nowIso }
    : null;
  if (!patch) return { ok: false };
  const { error } = await supabase.from("visa_types").update(patch).eq("id", entityId);
  return { ok: !error };
}

export async function applyCatalogSuggestionChange(params: {
  supabase: StaffSession["supabase"];
  entityType: CatalogSuggestionEntityType;
  entityId: string;
  field: string;
  newValue: unknown;
  sourceEmailId?: string | null;
}): Promise<SuggestionApplyResult> {
  if (params.entityType === "university") {
    return applyUniversitySuggestion(params.supabase, params.entityId, params.field, params.newValue, params.sourceEmailId ?? null);
  }
  if (params.entityType === "program") return applyProgramSuggestion(params.supabase, params.entityId, params.field, params.newValue);
  if (params.entityType === "scholarship") return applyScholarshipSuggestion(params.supabase, params.entityId, params.field, params.newValue);
  return applyVisaSuggestion(params.supabase, params.entityId, params.field, params.newValue);
}
