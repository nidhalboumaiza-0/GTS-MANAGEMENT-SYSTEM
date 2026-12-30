"use server";

import { revalidatePath } from "next/cache";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { removeStorageFilesIfUnreferenced } from "@/lib/supabase/storage";
import {
  createScholarshipFileSchema,
  createVisaFileSchema,
  deleteStudentFileSchema,
  reportVisaScholarshipSchema,
} from "./schemas";
import type { VisaScholarshipActionResult } from "./types";

function revalidateVisaScholarshipPaths(studentId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/universities`);
    if (studentId) revalidatePath(`/${loc}/students/${studentId}`);
  }
}

function mapFileError(message: string): VisaScholarshipActionResult["errorKey"] {
  const lower = message.toLowerCase();
  if (lower.includes("forbidden")) return "forbiddenEdit";
  if (lower.includes("already exists")) return "alreadyExists";
  if (lower.includes("not found")) return "notFound";
  return "actionFailed";
}

export async function assignVisaTypeToFileAction(input: {
  studentFileId: string;
  studentId: string;
  visaTypeId: string;
  locale: AppLocale;
}): Promise<VisaScholarshipActionResult> {
  const parsed = createVisaFileSchema.safeParse({ studentId: input.studentId, visaTypeId: input.visaTypeId, locale: input.locale });
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(input.studentFileId)) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase.rpc("assign_visa_type_to_student_file", {
    p_student_file_id: input.studentFileId,
    p_visa_type_id: parsed.data.visaTypeId,
  });
  if (error) return { errorKey: mapFileError(error.message) };
  revalidateVisaScholarshipPaths(parsed.data.studentId);
  return { ok: true, fileId: input.studentFileId };
}

export async function createVisaFileAction(input: {
  studentId: string;
  visaTypeId: string;
  locale: AppLocale;
}): Promise<VisaScholarshipActionResult> {
  const parsed = createVisaFileSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileId, error } = await session.supabase.rpc("create_visa_student_file", {
    p_student_id: parsed.data.studentId,
    p_visa_type_id: parsed.data.visaTypeId,
  });

  if (error || !fileId) return { errorKey: mapFileError(error?.message ?? "") };
  revalidateVisaScholarshipPaths(parsed.data.studentId);
  return { ok: true, fileId };
}

export async function createScholarshipFileAction(input: {
  studentId: string;
  scholarshipId: string;
  locale: AppLocale;
}): Promise<VisaScholarshipActionResult> {
  const parsed = createScholarshipFileSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: fileId, error } = await session.supabase.rpc(
    "create_scholarship_student_file",
    {
      p_student_id: parsed.data.studentId,
      p_scholarship_id: parsed.data.scholarshipId,
    },
  );

  if (error || !fileId) return { errorKey: mapFileError(error?.message ?? "") };
  revalidateVisaScholarshipPaths(parsed.data.studentId);
  return { ok: true, fileId };
}

export async function deleteStudentFileAction(input: {
  studentFileId: string;
  studentId: string;
  locale: AppLocale;
}): Promise<VisaScholarshipActionResult> {
  const parsed = deleteStudentFileSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: existing } = await session.supabase
    .from("student_files")
    .select("id, student_id, kind")
    .eq("id", parsed.data.studentFileId)
    .maybeSingle();

  if (!existing || existing.student_id !== parsed.data.studentId || existing.kind === "application") {
    return { errorKey: "notFound" };
  }

  // Collect every storage_path on this student_file before deleting so unshared
  // objects are removed from Storage without touching shared reused files.
  const { data: fileDocs } = await session.supabase
    .from("student_documents")
    .select("id")
    .eq("student_file_id", existing.id);
  const docIds = (fileDocs ?? []).map((d) => d.id);
  const { data: docFiles } = docIds.length
    ? await session.supabase
        .from("document_files")
        .select("storage_path")
        .in("student_document_id", docIds)
    : { data: [] as Array<{ storage_path: string }> };
  const candidatePaths = (docFiles ?? []).map((f) => f.storage_path);

  const { error } = await session.supabase
    .from("student_files")
    .delete()
    .eq("id", existing.id);

  if (error) return { errorKey: "forbiddenEdit" };
  await removeStorageFilesIfUnreferenced(session.supabase, candidatePaths);
  revalidateVisaScholarshipPaths(parsed.data.studentId);
  return { ok: true };
}

export async function reportVisaScholarshipOutdatedAction(input: {
  targetKind: "visa" | "scholarship";
  targetId: string;
  message: string;
  locale: AppLocale;
}): Promise<VisaScholarshipActionResult> {
  const parsed = reportVisaScholarshipSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const isVisa = parsed.data.targetKind === "visa";
  const { data, error } = await session.supabase
    .from("visa_scholarship_reports")
    .insert({
      visa_type_id: isVisa ? parsed.data.targetId : null,
      scholarship_id: isVisa ? null : parsed.data.targetId,
      reported_by: session.user.id,
      message: parsed.data.message.trim(),
    })
    .select("id")
    .single();

  if (error || !data) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "visa_scholarship_reported",
    p_entity: "visa_scholarship_reports",
    p_entity_id: data.id,
    p_details: {
      target_kind: parsed.data.targetKind,
      target_id: parsed.data.targetId,
    },
  });

  revalidateVisaScholarshipPaths();
  return { ok: true };
}
