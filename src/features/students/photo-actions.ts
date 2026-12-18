"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { signStudentPhotoUrls } from "@/lib/supabase/photo-urls";
import { STUDENT_FILES_BUCKET } from "@/lib/supabase/storage";

const PHOTO_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/photo\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

const preparePhotoSchema = z.object({
  studentId: z.string().uuid(),
  locale: z.enum(routing.locales),
});

const finalizePhotoSchema = z.object({
  studentId: z.string().uuid(),
  storagePath: z.string().regex(PHOTO_PATH_REGEX),
  locale: z.enum(routing.locales),
});

export type StudentPhotoActionResult = {
  ok?: boolean;
  errorKey?: "invalidInput" | "notFound" | "forbiddenEdit" | "storageError" | "noIdPhoto" | "actionFailed";
  signedUrl?: string;
  storagePath?: string;
  photoUrl?: string | null;
};

async function loadEditableStudent(session: StaffSession, studentId: string) {
  const { data: student } = await session.supabase
    .from("students")
    .select("id, first_name, last_name, assigned_to, status, photo_path")
    .eq("id", studentId)
    .maybeSingle();
  if (!student) return { ok: false as const, errorKey: "notFound" as const };
  const isAdmin = session.profile.role === "admin";
  if (!isAdmin && (student.assigned_to !== session.user.id || student.status === "archived")) {
    return { ok: false as const, errorKey: "forbiddenEdit" as const };
  }
  return { ok: true as const, student };
}

function revalidatePhotoViews(studentId: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/dashboard`);
    revalidatePath(`/${loc}/students`);
    revalidatePath(`/${loc}/students/registrations`);
    revalidatePath(`/${loc}/students/${studentId}`);
    revalidatePath(`/${loc}/students/${studentId}/edit`);
  }
}

export async function prepareStudentPhotoUploadAction(input: {
  studentId: string;
  locale: AppLocale;
}): Promise<StudentPhotoActionResult> {
  const parsed = preparePhotoSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudent(session, parsed.data.studentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const storagePath = `${access.student.id}/photo/${crypto.randomUUID()}.webp`;
  const { data, error } = await session.supabase.storage
    .from(STUDENT_FILES_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl) return { errorKey: "storageError" };
  return { ok: true, signedUrl: data.signedUrl, storagePath: data.path };
}

export async function finalizeStudentPhotoAction(input: {
  studentId: string;
  storagePath: string;
  locale: AppLocale;
}): Promise<StudentPhotoActionResult> {
  const parsed = finalizePhotoSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudent(session, parsed.data.studentId);
  if (!access.ok) return { errorKey: access.errorKey };
  if (!parsed.data.storagePath.startsWith(`${access.student.id}/photo/`)) {
    return { errorKey: "invalidInput" };
  }

  const previousPath = access.student.photo_path;
  const { error: updateErr } = await session.supabase
    .from("students")
    .update({ photo_path: parsed.data.storagePath, updated_at: new Date().toISOString() })
    .eq("id", access.student.id);

  if (updateErr) {
    await session.supabase.storage.from(STUDENT_FILES_BUCKET).remove([parsed.data.storagePath]);
    return { errorKey: "actionFailed" };
  }

  if (previousPath && previousPath !== parsed.data.storagePath) {
    await session.supabase.storage.from(STUDENT_FILES_BUCKET).remove([previousPath]);
  }

  const studentName = `${access.student.first_name} ${access.student.last_name}`.trim();
  await session.supabase.rpc("log_activity", {
    p_action: previousPath ? "student_photo_updated" : "student_photo_added",
    p_entity: "students",
    p_entity_id: access.student.id,
    p_student_id: access.student.id,
    p_details: { student_name: studentName },
  });

  const urlMap = await signStudentPhotoUrls(session.supabase, [parsed.data.storagePath]);
  revalidatePhotoViews(access.student.id);
  return { ok: true, storagePath: parsed.data.storagePath, photoUrl: urlMap.get(parsed.data.storagePath) ?? null };
}

export async function removeStudentPhotoAction(input: {
  studentId: string;
  locale: AppLocale;
}): Promise<StudentPhotoActionResult> {
  const parsed = preparePhotoSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudent(session, parsed.data.studentId);
  if (!access.ok) return { errorKey: access.errorKey };
  if (!access.student.photo_path) return { ok: true, photoUrl: null };

  const previousPath = access.student.photo_path;
  const { error: updateErr } = await session.supabase
    .from("students")
    .update({ photo_path: null, updated_at: new Date().toISOString() })
    .eq("id", access.student.id);
  if (updateErr) return { errorKey: "actionFailed" };

  await session.supabase.storage.from(STUDENT_FILES_BUCKET).remove([previousPath]);
  const studentName = `${access.student.first_name} ${access.student.last_name}`.trim();
  await session.supabase.rpc("log_activity", {
    p_action: "student_photo_deleted",
    p_entity: "students",
    p_entity_id: access.student.id,
    p_student_id: access.student.id,
    p_details: { student_name: studentName },
  });

  revalidatePhotoViews(access.student.id);
  return { ok: true, photoUrl: null };
}

export async function getStudentIdPhotoSourceAction(input: {
  studentId: string;
  locale: AppLocale;
}): Promise<StudentPhotoActionResult> {
  const parsed = preparePhotoSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const access = await loadEditableStudent(session, parsed.data.studentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const { data: idDocType } = await session.supabase
    .from("document_types")
    .select("id")
    .eq("code", "id_photo")
    .maybeSingle();
  if (!idDocType) return { errorKey: "noIdPhoto" };

  const { data: studentDocs } = await session.supabase
    .from("student_documents")
    .select("id")
    .eq("student_id", access.student.id)
    .eq("document_type_id", idDocType.id);
  const docIds = (studentDocs ?? []).map((d) => d.id);
  if (docIds.length === 0) return { errorKey: "noIdPhoto" };

  const { data: fileRow } = await session.supabase
    .from("document_files")
    .select("storage_path, mime_type")
    .in("student_document_id", docIds)
    .in("mime_type", ["image/jpeg", "image/png", "image/webp"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!fileRow?.storage_path) return { errorKey: "noIdPhoto" };

  const { data: signed, error } = await session.supabase.storage
    .from(STUDENT_FILES_BUCKET)
    .createSignedUrl(fileRow.storage_path, 120);
  if (error || !signed?.signedUrl) return { errorKey: "storageError" };

  return { ok: true, signedUrl: signed.signedUrl };
}
