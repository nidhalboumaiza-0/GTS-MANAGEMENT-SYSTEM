"use server";

import { revalidatePath } from "next/cache";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { applyEmailProposedChanges } from "./apply-changes";
import { syncRefusalReasonToApplications } from "./classify-persist";
import { didHumanEditProposals, recordEmailAiCorrection } from "./corrections";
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
  revalidatePath(`/${locale}/universities`, "layout");
  revalidatePath(`/${locale}/catalog/updates`);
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

async function verifyApplicationsBelongToStudent(
  session: StaffSession,
  studentId: string,
  changes: ProposedEmailChange[],
): Promise<boolean> {
  const appIds = [...new Set(changes.map((c) => c.applicationId).filter((v): v is string => Boolean(v)))];
  if (appIds.length === 0) return true;
  const { data } = await session.supabase
    .from("applications")
    .select("id")
    .eq("student_id", studentId)
    .in("id", appIds);
  const ownedIds = new Set((data ?? []).map((r) => r.id));
  return appIds.every((id) => ownedIds.has(id));
}

async function recordCorrectionHelper(
  admin: ReturnType<typeof createAdminClient>,
  params: {
    emailId: string;
    studentId: string;
    applicationId: string | null;
    category: string | null;
    summary: string | null;
    originalProposals: ProposedEmailChange[];
    correctedProposals: ProposedEmailChange[];
    action: "accepted_edited" | "dismissed";
    reason: string | null;
    userId: string;
  },
) {
  const appUniv = params.applicationId
    ? (await admin.from("applications").select("university_id").eq("id", params.applicationId).maybeSingle()).data?.university_id ?? null
    : null;
  await recordEmailAiCorrection(admin, {
    emailId: params.emailId,
    studentId: params.studentId,
    universityId: appUniv,
    originalType: params.category,
    originalProposals: params.originalProposals,
    correctedType: params.action === "accepted_edited" ? params.category : null,
    correctedProposals: params.correctedProposals,
    action: params.action,
    reason: params.reason,
    summarySnapshot: params.summary,
    correctedBy: params.userId,
  });
}

function asProposalList(raw: unknown): ProposedEmailChange[] {
  return Array.isArray(raw) ? (raw as ProposedEmailChange[]) : [];
}

async function claimEmailToCheck(admin: ReturnType<typeof createAdminClient>, emailId: string, patch: Database["public"]["Tables"]["emails"]["Update"]) {
  const { data, error } = await admin.from("emails").update(patch).eq("id", emailId).eq("review_status", "to_check").select("id").maybeSingle();
  return { claimed: data, error };
}

async function syncConfirmedRefusalIfNeeded(
  admin: ReturnType<typeof createAdminClient>,
  emailRow: { category: string | null; refusal_reason_category: string | null; refusal_reason: string | null },
  changes: ProposedEmailChange[],
): Promise<boolean> {
  const isRefusal = emailRow.category === "refusal" || changes.some((c) => c.kind === "application_status" && c.targetStatus === "refused");
  if (!isRefusal) return true;
  try {
    await syncRefusalReasonToApplications({ admin, proposals: changes, refusalCategory: emailRow.refusal_reason_category, refusalReason: emailRow.refusal_reason });
    return true;
  } catch {
    return false;
  }
}

async function validateAcceptRequest(session: StaffSession, emailId: string, changes: ProposedEmailChange[]) {
  const { data: emailRow } = await session.supabase.from("emails").select("id, student_id, application_id, category, summary, proposed_changes, confidence, model_used, is_restricted, refusal_reason_category, refusal_reason").eq("id", emailId).maybeSingle();
  if (!emailRow || emailRow.is_restricted) return { errorKey: "notFound" as const };
  if (!emailRow.student_id) return { errorKey: "unmatchedStudent" as const };
  if (!(await ensureStudentEditPermission(session, emailRow.student_id))) return { errorKey: "forbidden" as const };
  if (changes.some((c) => c.kind === "application_status" && !c.applicationId)) return { errorKey: "selectApplication" as const };
  if (!(await verifyApplicationsBelongToStudent(session, emailRow.student_id, changes))) return { errorKey: "invalidInput" as const };
  return { emailRow: { ...emailRow, student_id: emailRow.student_id } };
}

export async function acceptEmailToCheckAction(input: { emailId: string; changes: ProposedEmailChange[]; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = acceptProposedChangesSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const check = await validateAcceptRequest(session, parsed.data.emailId, parsed.data.changes);
  if (!check.emailRow) return { errorKey: check.errorKey };
  const { emailRow } = check;
  const admin = createAdminClient();
  const { claimed } = await claimEmailToCheck(admin, emailRow.id, { review_status: "confirmed", ai_status: "done" });
  if (!claimed) return { errorKey: "alreadyHandled" };
  const studentName = await loadStudentFullName(session, emailRow.student_id);
  await applyEmailProposedChanges({ admin, userSupabase: session.supabase, emailId: emailRow.id, studentId: emailRow.student_id, studentName, confidence: Number(emailRow.confidence ?? 0.5), model: emailRow.model_used ?? "staff", actorMode: "staff", actorUserId: session.user.id, changes: parsed.data.changes });
  if (!(await syncConfirmedRefusalIfNeeded(admin, emailRow, parsed.data.changes))) return { errorKey: "actionFailed" };
  const origProposals = asProposalList(emailRow.proposed_changes);
  if (didHumanEditProposals(origProposals, parsed.data.changes)) await recordCorrectionHelper(admin, { emailId: emailRow.id, studentId: emailRow.student_id, applicationId: emailRow.application_id, category: emailRow.category, summary: emailRow.summary, originalProposals: origProposals, correctedProposals: parsed.data.changes, action: "accepted_edited", reason: null, userId: session.user.id });
  await session.supabase.rpc("log_activity", { p_action: "email_ai_accepted", p_entity: "emails", p_entity_id: emailRow.id, p_student_id: emailRow.student_id, p_details: { student_name: studentName, changes_count: parsed.data.changes.length } });
  revalidateEmailAndStudentRoutes(parsed.data.locale, emailRow.student_id);
  return {};
}

async function canDismissEmail(session: StaffSession, studentId: string | null): Promise<boolean> {
  return studentId ? ensureStudentEditPermission(session, studentId) : session.profile.role === "admin";
}

export async function dismissEmailToCheckAction(input: { emailId: string; reason?: string; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = dismissEmailCheckSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: emailRow } = await session.supabase.from("emails").select("id, student_id, application_id, category, summary, proposed_changes, is_restricted").eq("id", parsed.data.emailId).maybeSingle();
  if (!emailRow || emailRow.is_restricted) return { errorKey: "notFound" };
  if (!(await canDismissEmail(session, emailRow.student_id))) return { errorKey: "forbidden" };

  const cleanReason = parsed.data.reason?.trim() || null;
  const admin = createAdminClient();
  const { claimed, error } = await claimEmailToCheck(admin, emailRow.id, { review_status: "ignored", ai_status: "skipped_human", dismiss_reason: cleanReason });
  if (error) return { errorKey: "actionFailed" };
  if (!claimed) return { errorKey: "alreadyHandled" };
  if (emailRow.student_id) {
    await recordCorrectionHelper(admin, { emailId: emailRow.id, studentId: emailRow.student_id, applicationId: emailRow.application_id, category: emailRow.category, summary: emailRow.summary, originalProposals: asProposalList(emailRow.proposed_changes), correctedProposals: [], action: "dismissed", reason: cleanReason, userId: session.user.id });
  }
  await session.supabase.rpc("log_activity", { p_action: "email_ai_dismissed", p_entity: "emails", p_entity_id: emailRow.id, p_student_id: emailRow.student_id ?? undefined, p_details: cleanReason ? { reason: cleanReason } : {} });
  revalidateEmailAndStudentRoutes(parsed.data.locale, emailRow.student_id);
  return {};
}

export async function toggleStudentTaskAction(input: { taskId: string; done: boolean; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = toggleStudentTaskSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: row } = await session.supabase.from("student_tasks").select("id, student_id, title").eq("id", parsed.data.taskId).maybeSingle();
  if (!row) return { errorKey: "notFound" };
  const { error } = await session.supabase.from("student_tasks").update({ done_at: parsed.data.done ? new Date().toISOString() : null, done_by: parsed.data.done ? session.user.id : null }).eq("id", row.id);
  if (error) return { errorKey: "forbidden" };
  await session.supabase.rpc("log_activity", { p_action: parsed.data.done ? "student_task_completed" : "student_task_reopened", p_entity: "student_tasks", p_entity_id: row.id, p_student_id: row.student_id, p_details: { task_title: row.title } });
  revalidateEmailAndStudentRoutes(parsed.data.locale, row.student_id);
  return {};
}

export async function createStudentTaskAction(input: { studentId: string; title: string; dueDate?: string | null; locale: string }): Promise<{ errorKey?: string }> {
  const parsed = createStudentTaskSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase.from("student_tasks").insert({ student_id: parsed.data.studentId, title: parsed.data.title, due_date: parsed.data.dueDate ?? null, task_type: "general", created_by_ai: false, created_by: session.user.id }).select("id").single();
  if (error || !data) return { errorKey: "forbidden" };
  await session.supabase.rpc("log_activity", { p_action: "student_task_created", p_entity: "student_tasks", p_entity_id: data.id, p_student_id: parsed.data.studentId, p_details: { task_title: parsed.data.title } });
  revalidateEmailAndStudentRoutes(parsed.data.locale, parsed.data.studentId);
  return {};
}
