"use server";

import { revalidatePath } from "next/cache";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyEmailProposedChanges } from "./apply-changes";
import {
  acceptProposedChangesSchema,
  createStudentTaskSchema,
  dismissEmailCheckSchema,
  toggleStudentTaskSchema,
  undoEmailAiChangeSchema,
  type ProposedEmailChange,
} from "./schemas";

function revalidateEmailAndStudentRoutes(locale: string, studentId?: string | null) {
  revalidatePath(`/${locale}/emails/to-check`);
  revalidatePath(`/${locale}/emails`);
  revalidatePath(`/${locale}/students`);
  revalidatePath(`/${locale}`, "layout");
  if (studentId) revalidatePath(`/${locale}/students/${studentId}`);
}

async function ensureStudentEditPermission(session: StaffSession, studentId: string): Promise<boolean> {
  const { data } = await session.supabase.rpc("can_edit_student", { target_student_id: studentId });
  return Boolean(data);
}

export async function undoEmailAiChangeAction(input: {
  changeId: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = undoEmailAiChangeSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: changeRow } = await session.supabase
    .from("email_ai_changes")
    .select("student_id")
    .eq("id", parsed.data.changeId)
    .maybeSingle();

  const { error } = await session.supabase.rpc("undo_email_ai_change", {
    p_change_id: parsed.data.changeId,
  });
  if (error) {
    if (error.message.includes("Forbidden")) return { errorKey: "forbidden" };
    if (error.message.includes("Changed since AI update")) return { errorKey: "changedSinceAi" };
    return { errorKey: "actionFailed" };
  }

  revalidateEmailAndStudentRoutes(parsed.data.locale, changeRow?.student_id);
  return {};
}

async function loadStudentFullName(session: StaffSession, studentId: string): Promise<string> {
  const { data } = await session.supabase.from("students").select("first_name, last_name").eq("id", studentId).single();
  return data ? `${data.first_name} ${data.last_name}`.trim() : "";
}

export async function acceptEmailToCheckAction(input: {
  emailId: string;
  changes: ProposedEmailChange[];
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = acceptProposedChangesSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: emailRow } = await session.supabase.from("emails").select("id, student_id, confidence, model_used, is_restricted").eq("id", parsed.data.emailId).maybeSingle();
  if (!emailRow || emailRow.is_restricted) return { errorKey: "notFound" };
  if (!emailRow.student_id) return { errorKey: "unmatchedStudent" };
  if (!(await ensureStudentEditPermission(session, emailRow.student_id))) return { errorKey: "forbidden" };
  if (parsed.data.changes.some((c) => c.kind === "application_status" && !c.applicationId)) return { errorKey: "selectApplication" };

  const studentName = await loadStudentFullName(session, emailRow.student_id);
  const admin = createAdminClient();
  await applyEmailProposedChanges({
    admin,
    userSupabase: session.supabase,
    emailId: emailRow.id,
    studentId: emailRow.student_id,
    studentName,
    confidence: Number(emailRow.confidence ?? 0.5),
    model: emailRow.model_used ?? "staff",
    actorMode: "staff",
    actorUserId: session.user.id,
    changes: parsed.data.changes,
  });

  const { error: updErr } = await admin.from("emails").update({ review_status: "confirmed", ai_status: "done" }).eq("id", emailRow.id);
  if (updErr) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", { p_action: "email_ai_accepted", p_entity: "emails", p_entity_id: emailRow.id, p_student_id: emailRow.student_id, p_details: { student_name: studentName, changes_count: parsed.data.changes.length } });
  revalidateEmailAndStudentRoutes(parsed.data.locale, emailRow.student_id);
  return {};
}

export async function dismissEmailToCheckAction(input: {
  emailId: string;
  reason?: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = dismissEmailCheckSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: emailRow } = await session.supabase
    .from("emails")
    .select("id, student_id, is_restricted")
    .eq("id", parsed.data.emailId)
    .maybeSingle();
  if (!emailRow || emailRow.is_restricted) return { errorKey: "notFound" };

  const allowed = emailRow.student_id
    ? await ensureStudentEditPermission(session, emailRow.student_id)
    : session.profile.role === "admin";
  if (!allowed) return { errorKey: "forbidden" };

  const cleanReason = parsed.data.reason?.trim() || null;
  const admin = createAdminClient();
  const { error } = await admin
    .from("emails")
    .update({ review_status: "ignored", ai_status: "skipped_human", dismiss_reason: cleanReason })
    .eq("id", emailRow.id);
  if (error) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "email_ai_dismissed",
    p_entity: "emails",
    p_entity_id: emailRow.id,
    p_student_id: emailRow.student_id ?? undefined,
    p_details: cleanReason ? { reason: cleanReason } : {},
  });

  revalidateEmailAndStudentRoutes(parsed.data.locale, emailRow.student_id);
  return {};
}

export async function toggleStudentTaskAction(input: {
  taskId: string;
  done: boolean;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = toggleStudentTaskSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: row } = await session.supabase
    .from("student_tasks")
    .select("id, student_id, title")
    .eq("id", parsed.data.taskId)
    .maybeSingle();
  if (!row) return { errorKey: "notFound" };

  const { error } = await session.supabase
    .from("student_tasks")
    .update({
      done_at: parsed.data.done ? new Date().toISOString() : null,
      done_by: parsed.data.done ? session.user.id : null,
    })
    .eq("id", row.id);
  if (error) return { errorKey: "forbidden" };

  await session.supabase.rpc("log_activity", {
    p_action: parsed.data.done ? "student_task_completed" : "student_task_reopened",
    p_entity: "student_tasks",
    p_entity_id: row.id,
    p_student_id: row.student_id,
    p_details: { task_title: row.title },
  });

  revalidateEmailAndStudentRoutes(parsed.data.locale, row.student_id);
  return {};
}

export async function createStudentTaskAction(input: {
  studentId: string;
  title: string;
  dueDate?: string | null;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = createStudentTaskSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("student_tasks")
    .insert({
      student_id: parsed.data.studentId,
      title: parsed.data.title,
      due_date: parsed.data.dueDate ?? null,
      task_type: "general",
      created_by_ai: false,
      created_by: session.user.id,
    })
    .select("id")
    .single();
  if (error || !data) return { errorKey: "forbidden" };

  await session.supabase.rpc("log_activity", {
    p_action: "student_task_created",
    p_entity: "student_tasks",
    p_entity_id: data.id,
    p_student_id: parsed.data.studentId,
    p_details: { task_title: parsed.data.title },
  });

  revalidateEmailAndStudentRoutes(parsed.data.locale, parsed.data.studentId);
  return {};
}
