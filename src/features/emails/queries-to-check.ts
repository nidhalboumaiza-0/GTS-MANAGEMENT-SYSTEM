import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import type { ProposedEmailChange } from "./ai/schemas";
import type {
  EmailAiChangeItem,
  EmailAttachmentMeta,
  EmailListItem,
  EmailsToCheckBundle,
  StudentTaskItem,
} from "./types";

const PAGE_SIZE = 20;

export function parseProposedChanges(raw: unknown): ProposedEmailChange[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ProposedEmailChange => Boolean(item && typeof item === "object"));
}

export function parseAttachmentsList(raw: unknown): EmailAttachmentMeta[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((a) => ({
      name: typeof a.name === "string" ? a.name : "attachment",
      contentType: typeof a.contentType === "string" ? a.contentType : "application/octet-stream",
      size: typeof a.size === "number" ? a.size : 0,
      part: typeof a.part === "string" ? a.part : "att-1",
    }));
}

export function asNullableStr(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

export function asNullableNum(v: unknown): number | null {
  return v !== null && v !== undefined ? Number(v) : null;
}

function mapToCheckRow(r: Record<string, unknown>, readIds: Set<string>): EmailListItem {
  const stu = r.students as { first_name?: string; last_name?: string } | null;
  const studentName = stu ? `${stu.first_name ?? ""} ${stu.last_name ?? ""}`.trim() : null;
  const id = String(r.id);
  return {
    id,
    imapUid: typeof r.imap_uid === "number" ? r.imap_uid : null,
    studentId: asNullableStr(r.student_id),
    studentName: studentName || null,
    applicationId: asNullableStr(r.application_id),
    universityName: null,
    matchedBy: asNullableStr(r.matched_by),
    sender: String(r.sender ?? ""),
    senderName: asNullableStr(r.sender_name),
    subject: String(r.subject ?? ""),
    receivedAt: String(r.received_at ?? ""),
    bodyText: asNullableStr(r.body_text),
    bodyPrunedAt: asNullableStr(r.body_pruned_at),
    attachments: parseAttachmentsList(r.attachments),
    isRestricted: Boolean(r.is_restricted),
    isRead: readIds.has(id),
    summary: asNullableStr(r.summary),
    category: asNullableStr(r.category),
    deadline: asNullableStr(r.deadline),
    urgency: asNullableStr(r.urgency),
    importance: asNullableNum(r.importance),
    importanceReason: asNullableStr(r.importance_reason),
    confidence: asNullableNum(r.confidence),
    modelUsed: asNullableStr(r.model_used),
    reviewStatus: asNullableStr(r.review_status),
    aiStatus: asNullableStr(r.ai_status),
    lastError: asNullableStr(r.last_error),
    dismissReason: asNullableStr(r.dismiss_reason),
    proposedChanges: parseProposedChanges(r.proposed_changes),
    aiAttachmentMeta: (r.ai_attachment_meta as EmailListItem["aiAttachmentMeta"]) ?? null,
  };
}

export async function getEmailsToCheckCount(
  supabase: SupabaseClient<Database>,
  userId: string,
  role: string,
): Promise<number> {
  if (role === "admin") {
    const { count } = await supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("is_restricted", false)
      .eq("review_status", "to_check");
    return count ?? 0;
  }

  const { count } = await supabase
    .from("emails")
    .select("id, students!inner(assigned_to)", { count: "exact", head: true })
    .eq("is_restricted", false)
    .eq("review_status", "to_check")
    .eq("students.assigned_to", userId);
  return count ?? 0;
}

async function fetchApplicationsByStudentIds(
  supabase: SupabaseClient<Database>,
  studentIds: string[],
): Promise<Map<string, Array<{ id: string; universityName: string; programName: string | null; status: string }>>> {
  const map = new Map<string, Array<{ id: string; universityName: string; programName: string | null; status: string }>>();
  if (studentIds.length === 0) return map;
  const { data } = await supabase
    .from("applications")
    .select("id, student_id, status, universities!applications_university_id_fkey(name), university_programs(name)")
    .in("student_id", studentIds);

  for (const row of data ?? []) {
    const uni = row.universities as { name?: string } | null;
    const prog = row.university_programs as { name?: string } | null;
    const list = map.get(row.student_id) ?? [];
    list.push({ id: row.id, universityName: uni?.name ?? "University", programName: prog?.name ?? null, status: row.status });
    map.set(row.student_id, list);
  }
  return map;
}

export async function getEmailsToCheckData(locale: AppLocale, page = 1): Promise<EmailsToCheckBundle> {
  const session = await requireUser({ locale });
  const safePage = Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;
  const from = (safePage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const baseSelect =
    "id, imap_uid, student_id, application_id, matched_by, sender, sender_name, subject, received_at, body_text, body_pruned_at, attachments, is_restricted, summary, category, deadline, urgency, importance, importance_reason, confidence, model_used, review_status, ai_status, last_error, dismiss_reason, proposed_changes, ai_attachment_meta";

  const query =
    session.profile.role === "admin"
      ? session.supabase.from("emails").select(`${baseSelect}, students(first_name, last_name)`, { count: "exact" }).eq("is_restricted", false).eq("review_status", "to_check")
      : session.supabase.from("emails").select(`${baseSelect}, students!inner(first_name, last_name, assigned_to)`, { count: "exact" }).eq("is_restricted", false).eq("review_status", "to_check").eq("students.assigned_to", session.user.id);

  const [listRes, readsRes] = await Promise.all([
    query.order("received_at", { ascending: false }).range(from, to),
    session.supabase.from("email_reads").select("email_id").eq("user_id", session.user.id),
  ]);

  const rows = (listRes.data ?? []) as Array<Record<string, unknown>>;
  const studentIds = [...new Set(rows.map((r) => asNullableStr(r.student_id)).filter((v): v is string => Boolean(v)))];
  const appsByStudent = await fetchApplicationsByStudentIds(session.supabase, studentIds);
  const readIds = new Set((readsRes.data ?? []).map((x) => x.email_id));
  const items = rows.map((r) => {
    const item = mapToCheckRow(r, readIds);
    return { ...item, studentApplications: item.studentId ? (appsByStudent.get(item.studentId) ?? []) : [] };
  });
  return { items, total: listRes.count ?? 0, page: safePage, pageSize: PAGE_SIZE };
}

function mapAiChangeRow(
  c: Pick<Database["public"]["Tables"]["email_ai_changes"]["Row"], "id" | "email_id" | "student_id" | "entity" | "entity_id" | "field" | "before_value" | "after_value" | "confidence" | "model" | "applied_by" | "applied_at" | "undone_by" | "undone_at">,
  nameMap: Map<string, string>,
): EmailAiChangeItem {
  return {
    id: c.id,
    emailId: c.email_id,
    studentId: c.student_id,
    entity: c.entity as EmailAiChangeItem["entity"],
    entityId: c.entity_id,
    field: c.field,
    beforeValue: c.before_value,
    afterValue: c.after_value,
    confidence: Number(c.confidence),
    model: c.model,
    appliedBy: c.applied_by as "ai" | "staff",
    appliedAt: c.applied_at,
    undoneAt: c.undone_at,
    undoneByName: c.undone_by ? (nameMap.get(c.undone_by) ?? null) : null,
  };
}

export async function getStudentTasksAndAiChanges(
  locale: AppLocale,
  studentId: string,
): Promise<{ tasks: StudentTaskItem[]; aiChanges: EmailAiChangeItem[]; visaAiNote: string | null }> {
  const session = await requireUser({ locale });

  const [tasksRes, changesRes, profilesRes, visaRes] = await Promise.all([
    session.supabase.from("student_tasks").select("id, student_id, application_id, source_email_id, task_type, title, due_date, created_by_ai, created_by, done_at, done_by, created_at").eq("student_id", studentId).order("done_at", { ascending: true, nullsFirst: true }).order("due_date", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    session.supabase.from("email_ai_changes").select("id, email_id, student_id, entity, entity_id, field, before_value, after_value, confidence, model, applied_by, applied_at, undone_by, undone_at").eq("student_id", studentId).order("applied_at", { ascending: false }).limit(20),
    session.supabase.from("profiles").select("id, full_name"),
    session.supabase.from("student_files").select("ai_status_note").eq("student_id", studentId).eq("kind", "visa").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const nameMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));
  const tasks: StudentTaskItem[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id,
    studentId: t.student_id,
    applicationId: t.application_id,
    sourceEmailId: t.source_email_id,
    taskType: t.task_type,
    title: t.title,
    dueDate: t.due_date,
    createdByAi: t.created_by_ai,
    createdByName: t.created_by ? (nameMap.get(t.created_by) ?? null) : null,
    doneAt: t.done_at,
    doneByName: t.done_by ? (nameMap.get(t.done_by) ?? null) : null,
    createdAt: t.created_at,
  }));

  return {
    tasks,
    aiChanges: (changesRes.data ?? []).map((c) => mapAiChangeRow(c, nameMap)),
    visaAiNote: visaRes.data?.ai_status_note ?? null,
  };
}
