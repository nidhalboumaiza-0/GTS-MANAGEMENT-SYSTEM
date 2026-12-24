import "server-only";
import { z } from "zod";
import type { AssistantToolContext } from "./student-tools";

const MAX_EMAIL_BODY_TOOL_CHARS = 3500;

export const listEmailsInput = z.object({
  studentId: z.string().uuid(),
  limit: z.number().int().min(1).max(20).default(15),
});

export async function listEmailsTool(ctx: AssistantToolContext, input: z.infer<typeof listEmailsInput>) {
  const { data } = await ctx.supabase
    .from("emails")
    .select("id, sender, subject, summary, category, importance, deadline, received_at")
    .eq("student_id", input.studentId)
    .eq("is_restricted", false)
    .order("received_at", { ascending: false })
    .limit(input.limit);
  return { items: data ?? [] };
}

export const getEmailInput = z.object({ emailId: z.string().uuid() });

export async function getEmailTool(ctx: AssistantToolContext, input: z.infer<typeof getEmailInput>) {
  const { data } = await ctx.supabase
    .from("emails")
    .select("id, student_id, sender, sender_name, subject, summary, category, importance, deadline, received_at, body_text, is_restricted")
    .eq("id", input.emailId)
    .eq("is_restricted", false)
    .maybeSingle();
  if (!data) return { found: false };
  const body = data.body_text ? data.body_text.slice(0, MAX_EMAIL_BODY_TOOL_CHARS) : null;
  return {
    found: true,
    email: {
      id: data.id,
      studentId: data.student_id,
      sender: data.sender,
      senderName: data.sender_name,
      subject: data.subject,
      summary: data.summary,
      category: data.category,
      importance: data.importance,
      deadline: data.deadline,
      receivedAt: data.received_at,
      bodyText: body,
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
  const { data } = await ctx.supabase.rpc("search_emails_fts", {
    p_query: input.query,
    p_student_id: input.studentId ?? undefined,
    p_limit: input.limit,
  });
  return { items: data ?? [] };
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
  const { data } = await query;
  return { items: data ?? [] };
}

export const getUniversityInput = z.object({ universityId: z.string().uuid() });

export async function getUniversityTool(ctx: AssistantToolContext, input: z.infer<typeof getUniversityInput>) {
  const [uniRes, appsRes, contactsRes] = await Promise.all([
    ctx.supabase
      .from("universities")
      .select("id, name, city, website, application_url, language_requirement, default_fee_amount, fee_currency, notes, countries(code, name_fr)")
      .eq("id", input.universityId)
      .maybeSingle(),
    ctx.supabase
      .from("applications")
      .select("status")
      .eq("university_id", input.universityId),
    ctx.supabase
      .from("university_contacts")
      .select("id, office, person_name, role, email, phone, email_domain, times_seen, last_seen_at")
      .eq("university_id", input.universityId)
      .eq("is_active", true)
      .order("times_seen", { ascending: false })
      .limit(20),
  ]);
  if (!uniRes.data) return { found: false };
  const counts: Record<string, number> = { total: (appsRes.data ?? []).length };
  for (const a of appsRes.data ?? []) counts[a.status] = (counts[a.status] ?? 0) + 1;
  return { found: true, university: uniRes.data, contacts: contactsRes.data ?? [], agencyStats: counts };
}

export const searchCatalogInput = z.object({
  countryCode: z.string().max(4).optional(),
  query: z.string().max(120).optional(),
  limit: z.number().int().min(1).max(20).default(12),
});

export async function searchCatalogTool(ctx: AssistantToolContext, input: z.infer<typeof searchCatalogInput>) {
  let query = ctx.supabase
    .from("universities")
    .select("id, name, city, application_url, language_requirement, default_fee_amount, fee_currency, countries!inner(code, name_fr)")
    .eq("is_active", true)
    .order("name")
    .limit(input.limit);
  if (input.countryCode) query = query.eq("countries.code", input.countryCode.toLowerCase());
  if (input.query) query = query.ilike("name", `%${input.query.trim()}%`);
  const { data } = await query;
  return { items: data ?? [] };
}
