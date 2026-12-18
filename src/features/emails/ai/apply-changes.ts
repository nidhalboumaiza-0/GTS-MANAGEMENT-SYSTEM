import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { ProposedEmailChange } from "./schemas";

export interface ApplyChangesParams {
  admin: SupabaseClient<Database>;
  userSupabase?: SupabaseClient<Database>;
  emailId: string;
  studentId: string;
  studentName: string;
  confidence: number;
  model: string;
  actorMode: "ai" | "staff";
  actorUserId: string | null;
  changes: ProposedEmailChange[];
}

export interface AppliedChangeSummary {
  changeIds: string[];
  createdTaskIds: string[];
  createdDocumentTask: boolean;
}

const TASK_TYPE_BY_KIND: Record<string, Database["public"]["Tables"]["student_tasks"]["Insert"]["task_type"]> = {
  task_documents: "documents_requested",
  task_payment: "payment_requested",
  task_deadline: "deadline",
  task_interview: "interview",
  task_refund: "refund",
};

function buildTaskMetadata(change: ProposedEmailChange): Record<string, Json> {
  const metadata: Record<string, Json> = {};
  if (change.documentCodes.length > 0) metadata.documentCodes = change.documentCodes;
  if (change.amountMinor !== null) metadata.amountMinor = change.amountMinor;
  if (change.currency) metadata.currency = change.currency;
  return metadata;
}

async function recordEmailChangeRow(p: ApplyChangesParams, params: {
  entity: "applications" | "student_tasks" | "student_files";
  entityId: string;
  field: string;
  beforeValue: Json | null;
  afterValue: Json | null;
}): Promise<string | null> {
  const { data } = await p.admin
    .from("email_ai_changes")
    .insert({
      email_id: p.emailId,
      student_id: p.studentId,
      entity: params.entity,
      entity_id: params.entityId,
      field: params.field,
      before_value: params.beforeValue,
      after_value: params.afterValue,
      confidence: p.confidence,
      model: p.model,
      applied_by: p.actorMode,
      applied_by_user_id: p.actorUserId,
    })
    .select("id")
    .single();
  return data?.id ?? null;
}

async function logAiEntityAudit(
  p: ApplyChangesParams,
  entity: string,
  entityId: string,
  changes: Record<string, Json>,
  extraDetails: Record<string, Json>,
) {
  if (p.actorMode !== "ai") return;
  await p.admin.from("activity_log").insert({
    actor_id: null,
    action: "email_ai_auto_applied",
    entity,
    entity_id: entityId,
    student_id: p.studentId,
    changes,
    details: {
      by_ai: true,
      email_id: p.emailId,
      confidence: p.confidence,
      model: p.model,
      student_name: p.studentName,
      ...extraDetails,
    },
  });
}

async function applySingleApplicationStatus(p: ApplyChangesParams, change: ProposedEmailChange): Promise<string | null> {
  if (!change.applicationId || !change.targetStatus) return null;
  if (p.actorMode === "ai") {
    const { data, error } = await p.admin.rpc("ai_apply_application_status", {
      p_application_id: change.applicationId,
      p_new_status: change.targetStatus,
      p_email_id: p.emailId,
      p_confidence: p.confidence,
      p_model: p.model,
    });
    if (error) throw new Error(`AI application update failed: ${error.message}`);
    return typeof data === "string" ? data : null;
  }

  const db = p.userSupabase ?? p.admin;
  const { data: beforeRow } = await db.from("applications").select("status").eq("id", change.applicationId).maybeSingle();
  if (!beforeRow || beforeRow.status === change.targetStatus) return null;

  const { error } = await db.from("applications").update({ status: change.targetStatus }).eq("id", change.applicationId);
  if (error) throw new Error(`Application status update failed: ${error.message}`);
  return recordEmailChangeRow(p, {
    entity: "applications",
    entityId: change.applicationId,
    field: "status",
    beforeValue: beforeRow.status,
    afterValue: change.targetStatus,
  });
}

async function applySingleTaskChange(
  p: ApplyChangesParams,
  change: ProposedEmailChange,
): Promise<{ changeId: string | null; taskId: string | null; isDocsTask: boolean }> {
  const taskType = TASK_TYPE_BY_KIND[change.kind] ?? "general";
  const title = (change.title ?? change.note ?? "Email follow-up").trim().slice(0, 480);

  const { data: task, error } = await p.admin
    .from("student_tasks")
    .insert({
      student_id: p.studentId,
      application_id: change.applicationId ?? null,
      source_email_id: p.emailId,
      task_type: taskType,
      title,
      metadata: buildTaskMetadata(change),
      due_date: change.dueDate ?? null,
      created_by_ai: p.actorMode === "ai",
      created_by: p.actorUserId,
    })
    .select("id")
    .single();

  if (error || !task) throw new Error(`Task creation failed: ${error?.message ?? "unknown"}`);
  const changeId = await recordEmailChangeRow(p, {
    entity: "student_tasks",
    entityId: task.id,
    field: "created",
    beforeValue: null,
    afterValue: title,
  });
  await logAiEntityAudit(
    p,
    "student_tasks",
    task.id,
    { task: { before: null, after: title } },
    { ai_change_id: changeId, task_title: title, due_date: change.dueDate ?? null },
  );
  return { changeId, taskId: task.id, isDocsTask: taskType === "documents_requested" };
}

async function applySingleVisaNote(p: ApplyChangesParams, change: ProposedEmailChange): Promise<string | null> {
  const noteText = (change.note ?? change.title ?? "").trim().slice(0, 500);
  if (!noteText) return null;

  const { data: visaFile } = await p.admin
    .from("student_files")
    .select("id, ai_status_note")
    .eq("student_id", p.studentId)
    .eq("kind", "visa")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!visaFile || visaFile.ai_status_note === noteText) return null;

  const { error } = await p.admin.from("student_files").update({ ai_status_note: noteText }).eq("id", visaFile.id);
  if (error) throw new Error(`Visa file note update failed: ${error.message}`);

  const changeId = await recordEmailChangeRow(p, {
    entity: "student_files",
    entityId: visaFile.id,
    field: "ai_status_note",
    beforeValue: visaFile.ai_status_note,
    afterValue: noteText,
  });
  await logAiEntityAudit(
    p,
    "student_files",
    visaFile.id,
    { ai_status_note: { before: visaFile.ai_status_note, after: noteText } },
    { ai_change_id: changeId, kind: "visa" },
  );
  return changeId;
}

export async function applyEmailProposedChanges(p: ApplyChangesParams): Promise<AppliedChangeSummary> {
  const changeIds: string[] = [];
  const createdTaskIds: string[] = [];
  let createdDocumentTask = false;

  for (const change of p.changes) {
    if (change.kind === "application_status") {
      const cid = await applySingleApplicationStatus(p, change);
      if (cid) changeIds.push(cid);
    } else if (change.kind === "visa_note") {
      const cid = await applySingleVisaNote(p, change);
      if (cid) changeIds.push(cid);
    } else {
      const taskRes = await applySingleTaskChange(p, change);
      if (taskRes.changeId) changeIds.push(taskRes.changeId);
      if (taskRes.taskId) createdTaskIds.push(taskRes.taskId);
      if (taskRes.isDocsTask) createdDocumentTask = true;
    }
  }

  return { changeIds, createdTaskIds, createdDocumentTask };
}
