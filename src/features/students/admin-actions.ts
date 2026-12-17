"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateStudentPaths, type StudentActionResult } from "./action-helpers";
import {
  deleteStudentSchema,
  reassignStudentsSchema,
  setArchiveStudentSchema,
  type DeleteStudentInput,
  type ReassignStudentsInput,
  type SetArchiveStudentInput,
} from "./schemas";

async function collectStudentStoragePaths(
  adminClient: ReturnType<typeof createAdminClient>,
  studentId: string,
): Promise<string[]> {
  const pathSet = new Set<string>();
  const { data: fileRows } = await adminClient
    .from("document_files")
    .select("storage_path")
    .eq("student_id", studentId);

  for (const row of fileRows ?? []) {
    if (row.storage_path) pathSet.add(row.storage_path);
  }

  const bucket = adminClient.storage.from("student-files");
  const { data: rootEntries } = await bucket.list(studentId, { limit: 1000 });
  for (const entry of rootEntries ?? []) {
    if (!entry.name) continue;
    const prefix = `${studentId}/${entry.name}`;
    const { data: nested } = await bucket.list(prefix, { limit: 1000 });
    if (nested && nested.length > 0) {
      for (const file of nested) {
        if (file.name) pathSet.add(`${prefix}/${file.name}`);
      }
    } else if (entry.id) {
      pathSet.add(prefix);
    }
  }

  return Array.from(pathSet);
}

export async function reassignStudentsAction(
  input: ReassignStudentsInput,
): Promise<StudentActionResult> {
  const parsed = reassignStudentsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { studentIds, assignedTo, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { data: targetStaff } = await session.supabase
    .from("profiles")
    .select("id")
    .eq("id", assignedTo)
    .eq("is_active", true)
    .maybeSingle();

  if (!targetStaff) return { errorKey: "invalidAssignee" };

  const { error } = await session.supabase
    .from("students")
    .update({ assigned_to: assignedTo, updated_at: new Date().toISOString() })
    .in("id", studentIds);

  if (error) return { errorKey: "actionFailed" };
  for (const id of studentIds) revalidateStudentPaths(id);
  revalidateStudentPaths();
  return { ok: true };
}

export async function setArchiveStudentAction(
  input: SetArchiveStudentInput,
): Promise<StudentActionResult> {
  const parsed = setArchiveStudentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { studentId, archived, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { error } = await session.supabase.rpc("set_student_archive_state", {
    p_student_id: studentId,
    p_archived: archived,
  });

  if (error) return { errorKey: "actionFailed" };
  revalidateStudentPaths(studentId);
  return { ok: true, studentId };
}

export async function deleteStudentAction(
  input: DeleteStudentInput,
): Promise<StudentActionResult> {
  const parsed = deleteStudentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { studentId, confirmText, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { data: student } = await session.supabase
    .from("students")
    .select("id, first_name, last_name")
    .eq("id", studentId)
    .maybeSingle();

  if (!student) return { errorKey: "notFound" };

  const expectedName = `${student.first_name} ${student.last_name}`.trim().toLowerCase();
  if (confirmText.trim().toLowerCase() !== expectedName) {
    return { errorKey: "confirmNameMismatch" };
  }

  const adminClient = createAdminClient();
  const paths = await collectStudentStoragePaths(adminClient, studentId);
  if (paths.length > 0) {
    const { error: storageError } = await adminClient.storage
      .from("student-files")
      .remove(paths);
    if (storageError) return { errorKey: "storageDeleteFailed" };
  }

  const { error: deleteError } = await session.supabase
    .from("students")
    .delete()
    .eq("id", studentId);

  if (deleteError) return { errorKey: "actionFailed" };
  revalidateStudentPaths(studentId);
  return { ok: true };
}
