"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { buildStudentNotes, parseStudentNoteItems } from "./notes-builder";
import {
  deleteStudentNoteItemSchema,
  rebuildStudentNotesSchema,
  saveReplyTemplateSchema,
  saveStudentNoteItemSchema,
  toggleReplyTemplateSchema,
} from "./schemas";
import type { StudentNoteItem } from "./types";

async function canEditStudent(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], studentId: string) {
  const { data } = await supabase.rpc("can_edit_student", { target_student_id: studentId });
  return Boolean(data);
}

export async function saveStudentNoteItemAction(input: {
  studentId: string;
  itemId?: string;
  kind: StudentNoteItem["kind"];
  text: string;
  dueDate?: string | null;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = saveStudentNoteItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await canEditStudent(session.supabase, parsed.data.studentId))) return { errorKey: "forbidden" };

  const { data: existingRow } = await session.supabase
    .from("student_notes")
    .select("items")
    .eq("student_id", parsed.data.studentId)
    .maybeSingle();

  const items = parseStudentNoteItems(existingRow?.items);
  const now = new Date().toISOString();
  const nextItems = parsed.data.itemId
    ? items.map((it) =>
        it.id === parsed.data.itemId
          ? { ...it, kind: parsed.data.kind, text: parsed.data.text, due_date: parsed.data.dueDate ?? null, edited_by_human: true, edited_by: session.user.id, updated_at: now }
          : it,
      )
    : [
        { id: crypto.randomUUID(), kind: parsed.data.kind, text: parsed.data.text, due_date: parsed.data.dueDate ?? null, source_email_ids: [], edited_by_human: true, edited_by: session.user.id, updated_at: now },
        ...items,
      ];

  const { error } = await session.supabase.from("student_notes").upsert(
    { student_id: parsed.data.studentId, items: nextItems as unknown as NonNullable<Json> },
    { onConflict: "student_id" },
  );
  if (error) return { errorKey: "actionFailed" };

  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}`);
  return {};
}

export async function deleteStudentNoteItemAction(input: {
  studentId: string;
  itemId: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = deleteStudentNoteItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await canEditStudent(session.supabase, parsed.data.studentId))) return { errorKey: "forbidden" };

  const { data: existingRow } = await session.supabase
    .from("student_notes")
    .select("items")
    .eq("student_id", parsed.data.studentId)
    .maybeSingle();

  const items = parseStudentNoteItems(existingRow?.items).filter((it) => it.id !== parsed.data.itemId);
  const { error } = await session.supabase
    .from("student_notes")
    .update({ items: items as unknown as NonNullable<Json> })
    .eq("student_id", parsed.data.studentId);
  if (error) return { errorKey: "actionFailed" };

  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}`);
  return {};
}

export async function rebuildStudentNotesAction(input: {
  studentId: string;
  locale: string;
}): Promise<{ errorKey?: string; status?: string }> {
  const parsed = rebuildStudentNotesSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await canEditStudent(session.supabase, parsed.data.studentId))) return { errorKey: "forbidden" };

  const admin = createAdminClient();
  const res = await buildStudentNotes({ admin, studentId: parsed.data.studentId, forceRebuild: true });
  await admin.from("activity_log").insert({
    actor_id: session.user.id,
    action: "student_updated",
    entity: "students",
    entity_id: parsed.data.studentId,
    student_id: parsed.data.studentId,
    details: { notes_rebuild_status: res.status, item_count: res.itemCount },
  });

  revalidatePath(`/${parsed.data.locale}/students/${parsed.data.studentId}`);
  if (res.status === "paused_budget") return { errorKey: "aiPaused", status: res.status };
  if (res.status === "not_configured") return { errorKey: "aiNotConfigured", status: res.status };
  if (res.status === "failed") return { errorKey: "actionFailed", status: res.status };
  return { status: res.status };
}

export async function saveReplyTemplateAction(input: {
  id?: string;
  name: string;
  language: string;
  category: string;
  subject: string;
  body: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = saveReplyTemplateSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  if (parsed.data.id) {
    const { error } = await session.supabase
      .from("reply_templates")
      .update({ name: parsed.data.name, language: parsed.data.language, category: parsed.data.category, subject: parsed.data.subject, body: parsed.data.body, updated_at: new Date().toISOString() })
      .eq("id", parsed.data.id);
    if (error) return { errorKey: "actionFailed" };
  } else {
    const { error } = await session.supabase.from("reply_templates").insert({
      name: parsed.data.name, language: parsed.data.language, category: parsed.data.category,
      subject: parsed.data.subject, body: parsed.data.body, created_by: session.user.id,
    });
    if (error) return { errorKey: "actionFailed" };
  }

  revalidatePath(`/${parsed.data.locale}/config/reply-templates`);
  return {};
}

export async function toggleReplyTemplateActiveAction(input: {
  id: string;
  isActive: boolean;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = toggleReplyTemplateSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("reply_templates")
    .update({ is_active: parsed.data.isActive, updated_at: new Date().toISOString() })
    .eq("id", parsed.data.id);
  if (error) return { errorKey: "actionFailed" };

  revalidatePath(`/${parsed.data.locale}/config/reply-templates`);
  return {};
}
