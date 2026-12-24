import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin, requireUser } from "@/lib/auth";
import { parseStudentNoteItems } from "./notes-builder";
import type { ReplyTemplateItem, ReplyTemplateLanguage, StudentNotesRecord } from "./types";

const KIND_ORDER: Record<string, number> = {
  pending_action: 0,
  deadline: 1,
  risk: 2,
  fact: 3,
};

export async function getStudentNotesData(locale: AppLocale, studentId: string): Promise<StudentNotesRecord> {
  const session = await requireUser({ locale });
  const { data } = await session.supabase
    .from("student_notes")
    .select("student_id, items, last_built_at, last_email_received_at, last_error")
    .eq("student_id", studentId)
    .maybeSingle();

  const items = parseStudentNoteItems(data?.items).sort((a, b) => {
    const ka = KIND_ORDER[a.kind] ?? 9;
    const kb = KIND_ORDER[b.kind] ?? 9;
    if (ka !== kb) return ka - kb;
    if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
    if (a.due_date) return -1;
    if (b.due_date) return 1;
    return b.updated_at.localeCompare(a.updated_at);
  });

  return {
    studentId,
    items,
    lastBuiltAt: data?.last_built_at ?? null,
    lastEmailReceivedAt: data?.last_email_received_at ?? null,
    lastError: data?.last_error ?? null,
  };
}

export async function getReplyTemplatesAdminData(
  locale: AppLocale,
  filters?: { language?: string; category?: string },
): Promise<ReplyTemplateItem[]> {
  const session = await requireAdmin({ locale });
  let query = session.supabase
    .from("reply_templates")
    .select("id, name, language, category, subject, body, is_active, updated_at")
    .order("is_active", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(200);
  if (filters?.language) query = query.eq("language", filters.language);
  if (filters?.category) query = query.eq("category", filters.category);

  const { data } = await query;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    language: r.language as ReplyTemplateLanguage,
    category: r.category,
    subject: r.subject,
    body: r.body,
    isActive: r.is_active,
    updatedAt: r.updated_at,
  }));
}
