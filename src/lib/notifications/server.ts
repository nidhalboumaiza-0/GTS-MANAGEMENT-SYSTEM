import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type NotificationType =
  | "email_auto_applied"
  | "email_to_check"
  | "documents_requested"
  | "deadline_3d"
  | "deadline_1d"
  | "ai_budget_80"
  | "ai_paused_100"
  | "daily_digest"
  | "role_changed"
  | "student_document_uploaded"
  | "file_completed"
  | "document_rejected";

export interface NotificationInsertPayload {
  userId: string;
  studentId?: string | null;
  emailId?: string | null;
  taskId?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  link: string;
  isImportant?: boolean;
  dedupeKey?: string | null;
}

export async function getStudentNotificationRecipients(
  admin: SupabaseClient<Database>,
  studentId: string,
): Promise<{ recipientIds: string[]; assignedToId: string | null }> {
  const [studentRes, adminsRes] = await Promise.all([
    admin.from("students").select("assigned_to").eq("id", studentId).maybeSingle(),
    admin.from("profiles").select("id").eq("role", "admin").eq("is_active", true),
  ]);

  const recipientSet = new Set<string>();
  const assignedToId = studentRes.data?.assigned_to ?? null;
  if (assignedToId) {
    const { data: assignedProfile } = await admin
      .from("profiles")
      .select("id, is_active")
      .eq("id", assignedToId)
      .maybeSingle();
    if (assignedProfile?.is_active) recipientSet.add(assignedProfile.id);
  }
  for (const row of adminsRes.data ?? []) {
    recipientSet.add(row.id);
  }

  return { recipientIds: [...recipientSet], assignedToId };
}

export async function getAdminRecipientIds(
  admin: SupabaseClient<Database>,
): Promise<string[]> {
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "admin")
    .eq("is_active", true);
  return (data ?? []).map((r) => r.id);
}

export async function createNotificationsBatch(
  admin: SupabaseClient<Database>,
  items: NotificationInsertPayload[],
): Promise<number> {
  if (items.length === 0) return 0;

  const rows: Database["public"]["Tables"]["notifications"]["Insert"][] = items.map((n) => ({
    user_id: n.userId,
    student_id: n.studentId ?? null,
    email_id: n.emailId ?? null,
    task_id: n.taskId ?? null,
    type: n.type,
    title: n.title.slice(0, 290),
    body: n.body ? n.body.slice(0, 1000) : null,
    link: n.link,
    is_important: Boolean(n.isImportant),
    dedupe_key: n.dedupeKey ?? null,
  }));

  const withDedupe = rows.filter((r) => r.dedupe_key !== null);
  const withoutDedupe = rows.filter((r) => r.dedupe_key === null);
  let insertedCount = 0;

  if (withDedupe.length > 0) {
    const { data, error } = await admin
      .from("notifications")
      .upsert(withDedupe, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(`Failed creating deduped notifications: ${error.message}`);
    insertedCount += data?.length ?? 0;
  }

  if (withoutDedupe.length > 0) {
    const { data, error } = await admin
      .from("notifications")
      .insert(withoutDedupe)
      .select("id");
    if (error) throw new Error(`Failed creating notifications: ${error.message}`);
    insertedCount += data?.length ?? 0;
  }

  return insertedCount;
}
