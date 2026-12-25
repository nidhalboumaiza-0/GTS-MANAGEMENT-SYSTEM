import "server-only";
import { z } from "zod";
// eslint-disable-next-line gts/cross-feature-imports -- pure passport masker shared with email matcher
import { maskPassportsInText } from "@/features/emails/ai/match-redact";
import type { AssistantToolContext } from "./student-tools";

const MAX_EMAIL_BODY_TOOL_CHARS = 3500;

export const listEmailsInput = z.object({
  studentId: z.string().uuid(),
  limit: z.number().int().min(1).max(20).default(15),
});

export async function listEmailsTool(ctx: AssistantToolContext, input: z.infer<typeof listEmailsInput>) {
  const { data, error } = await ctx.supabase
    .from("emails")
    .select("id, sender, subject, summary, category, importance, deadline, received_at")
    .eq("student_id", input.studentId)
    .eq("is_restricted", false)
    .order("received_at", { ascending: false })
    .limit(input.limit);
  if (error) return { error: `list_emails failed: ${error.message}` };
  return {
    items: (data ?? []).map((e) => ({
      ...e,
      subject: maskPassportsInText(e.subject),
      summary: e.summary ? maskPassportsInText(e.summary) : null,
    })),
  };
}

export const getEmailInput = z.object({ emailId: z.string().uuid() });

export async function getEmailTool(ctx: AssistantToolContext, input: z.infer<typeof getEmailInput>) {
  const { data, error } = await ctx.supabase
    .from("emails")
    .select("id, student_id, sender, sender_name, subject, summary, category, importance, deadline, received_at, body_text, is_restricted")
    .eq("id", input.emailId)
    .eq("is_restricted", false)
    .maybeSingle();
  if (error) return { error: `get_email failed: ${error.message}` };
  if (!data) return { found: false };
  const rawBody = data.body_text ? data.body_text.slice(0, MAX_EMAIL_BODY_TOOL_CHARS) : null;
  return {
    found: true,
    email: {
      id: data.id,
      studentId: data.student_id,
      sender: data.sender,
      senderName: data.sender_name,
      subject: maskPassportsInText(data.subject),
      summary: data.summary ? maskPassportsInText(data.summary) : null,
      category: data.category,
      importance: data.importance,
      deadline: data.deadline,
      receivedAt: data.received_at,
      bodyText: rawBody ? maskPassportsInText(rawBody) : null,
      truncated: Boolean(data.body_text && data.body_text.length > MAX_EMAIL_BODY_TOOL_CHARS),
    },
  };
}

export const searchEmailsInput = z.object({
  query: z.string().trim().min(1).max(160),
  studentId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(20).default(15),
});

export async function searchEmailsTool(ctx: AssistantToolContext, input: z.infer<typeof searchEmailsInput>) {
  const { data, error } = await ctx.supabase.rpc("search_emails_fts", {
    p_query: input.query,
    p_student_id: input.studentId ?? undefined,
    p_limit: input.limit,
  });
  if (error) return { error: `search_emails failed: ${error.message}` };
  return {
    items: (data ?? []).map((e) => ({
      ...e,
      subject: maskPassportsInText(e.subject),
      summary: e.summary ? maskPassportsInText(e.summary) : null,
    })),
  };
}

export const getReplyTemplatesInput = z.object({
  language: z.enum(["fr", "en", "ar", "it", "es", "de", "pt", "ro"]).optional(),
  category: z.string().max(80).optional(),
});

export async function getReplyTemplatesTool(ctx: AssistantToolContext, input: z.infer<typeof getReplyTemplatesInput>) {
  let query = ctx.supabase
    .from("reply_templates")
    .select("id, name, language, category, subject, body")
    .eq("is_active", true)
    .order("name")
    .limit(20);
  if (input.language) query = query.eq("language", input.language);
  if (input.category) query = query.eq("category", input.category);
  const { data, error } = await query;
  if (error) return { error: `get_reply_templates failed: ${error.message}` };
  return { items: data ?? [] };
}

export const getUniversityInput = z.object({ universityId: z.string().uuid() });

export async function getUniversityTool(ctx: AssistantToolContext, input: z.infer<typeof getUniversityInput>) {
  const [uniRes, statsRes, contactsRes, transRes] = await Promise.all([
    ctx.supabase
      .from("universities")
      .select("id, name, city, website_url, application_url, how_to_apply, required_documents, language_requirement, teaching_languages, offers_doctorate, default_fee_amount, fee_currency, notes, countries(code, name_fr)")
      .eq("id", input.universityId)
      .maybeSingle(),
    ctx.supabase.rpc("get_university_agency_stats", {
      p_university_id: input.universityId,
    }),
    ctx.supabase
      .from("university_contacts")
      .select("id, office, person_name, role, email, phone, email_domain, times_seen, last_seen_at")
      .eq("university_id", input.universityId)
      .eq("is_active", true)
      .order("times_seen", { ascending: false })
      .limit(20),
    ctx.supabase
      .from("university_translations")
      .select("locale, source_hash, how_to_apply, language_requirement, required_documents, translated_at")
      .eq("university_id", input.universityId),
  ]);
  const firstErr = uniRes.error ?? statsRes.error ?? contactsRes.error;
  if (firstErr) return { error: `get_university failed: ${firstErr.message}` };
  if (!uniRes.data) return { found: false };
  return {
    found: true,
    university: uniRes.data,
    contacts: contactsRes.data ?? [],
    translations: transRes.data ?? [],
    agencyStats: statsRes.data ?? { total: 0 },
  };
}

export const searchCatalogInput = z.object({
  countryCode: z.string().max(4).optional(),
  fieldCode: z.string().max(64).optional(),
  levelCode: z.string().max(32).optional(),
  offersDoctorate: z.boolean().optional(),
  teachingLanguage: z.string().max(40).optional(),
  programQuery: z.string().max(120).optional(),
  query: z.string().max(120).optional(),
  limit: z.number().int().min(1).max(20).default(12),
});

export async function searchCatalogTool(ctx: AssistantToolContext, input: z.infer<typeof searchCatalogInput>) {
  const { data, error } = await ctx.supabase.rpc("search_catalog_for_assistant", {
    p_country_code: input.countryCode ?? undefined,
    p_field_code: input.fieldCode ?? undefined,
    p_level_code: input.levelCode ?? undefined,
    p_offers_doctorate: input.offersDoctorate ?? undefined,
    p_teaching_language: input.teachingLanguage ?? undefined,
    p_program_query: input.programQuery ?? undefined,
    p_query: input.query ?? undefined,
    p_limit: input.limit,
  });
  if (error) return { error: `search_catalog failed: ${error.message}` };
  return { items: data ?? [] };
}
