"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createPortalAccountSchema,
  managePortalAccountSchema,
  togglePortalAccountSchema,
} from "./schemas";

function generateStrongStudentPassword(): string {
  return `Gts!${crypto.randomBytes(12).toString("base64url")}7A`;
}

function revalidateStudentPortalPaths(studentId: string) {
  for (const locale of routing.locales) {
    revalidatePath(`/${locale}/students/${studentId}`);
  }
}

async function assertCanEditStudent(session: StaffSession, studentId: string): Promise<boolean> {
  const { data } = await session.supabase.rpc("can_edit_student", { target_student_id: studentId });
  return Boolean(data);
}

export interface StudentAccountActionResult {
  ok?: boolean;
  errorKey?: "invalidInput" | "forbidden" | "alreadyExists" | "notFound" | "actionFailed";
  temporaryPassword?: string;
  email?: string;
}

export async function createStudentPortalAccountAction(input: {
  studentId: string;
  email: string;
  locale: AppLocale;
}): Promise<StudentAccountActionResult> {
  const parsed = createPortalAccountSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await assertCanEditStudent(session, parsed.data.studentId))) {
    return { errorKey: "forbidden" };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("student_accounts")
    .select("user_id")
    .eq("student_id", parsed.data.studentId)
    .maybeSingle();
  if (existing) return { errorKey: "alreadyExists" };

  const tempPassword = generateStrongStudentPassword();
  const created = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: tempPassword,
    email_confirm: true,
  });
  if (created.error || !created.data.user) return { errorKey: "actionFailed" };

  const { error: insertErr } = await admin.from("student_accounts").insert({
    user_id: created.data.user.id,
    agency_id: session.profile.agency_id,
    student_id: parsed.data.studentId,
    is_active: true,
    must_change_password: true,
    created_by: session.user.id,
  });
  if (insertErr) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    return { errorKey: "actionFailed" };
  }

  await session.supabase.rpc("log_activity", {
    p_action: "staff_created",
    p_entity: "student_accounts",
    p_entity_id: parsed.data.studentId,
    p_student_id: parsed.data.studentId,
    p_details: { kind: "student_portal_account" },
  });
  revalidateStudentPortalPaths(parsed.data.studentId);
  return { ok: true, temporaryPassword: tempPassword, email: parsed.data.email };
}

export async function setStudentPortalAccountActiveAction(input: {
  studentId: string;
  active: boolean;
  locale: AppLocale;
}): Promise<StudentAccountActionResult> {
  const parsed = togglePortalAccountSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await assertCanEditStudent(session, parsed.data.studentId))) {
    return { errorKey: "forbidden" };
  }

  const admin = createAdminClient();
  const { data: acc } = await admin
    .from("student_accounts")
    .select("user_id")
    .eq("student_id", parsed.data.studentId)
    .maybeSingle();
  if (!acc) return { errorKey: "notFound" };

  const { error: updErr } = await admin
    .from("student_accounts")
    .update({ is_active: parsed.data.active })
    .eq("user_id", acc.user_id);
  if (updErr) return { errorKey: "actionFailed" };

  await admin.auth.admin.updateUserById(acc.user_id, {
    ban_duration: parsed.data.active ? "none" : "876000h",
  });
  if (!parsed.data.active) {
    await admin.auth.admin.signOut(acc.user_id, "global").catch(() => undefined);
  }

  await session.supabase.rpc("log_activity", {
    p_action: parsed.data.active ? "staff_enabled" : "staff_disabled",
    p_entity: "student_accounts",
    p_entity_id: parsed.data.studentId,
    p_student_id: parsed.data.studentId,
    p_details: { kind: "student_portal_account", is_active: parsed.data.active },
  });
  revalidateStudentPortalPaths(parsed.data.studentId);
  return { ok: true };
}

export async function resetStudentPortalPasswordAction(input: {
  studentId: string;
  locale: AppLocale;
}): Promise<StudentAccountActionResult> {
  const parsed = managePortalAccountSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  if (!(await assertCanEditStudent(session, parsed.data.studentId))) {
    return { errorKey: "forbidden" };
  }

  const admin = createAdminClient();
  const { data: acc } = await admin
    .from("student_accounts")
    .select("user_id")
    .eq("student_id", parsed.data.studentId)
    .maybeSingle();
  if (!acc) return { errorKey: "notFound" };

  const tempPassword = generateStrongStudentPassword();
  const { error: authErr } = await admin.auth.admin.updateUserById(acc.user_id, { password: tempPassword });
  if (authErr) return { errorKey: "actionFailed" };

  await admin.from("student_accounts").update({ must_change_password: true }).eq("user_id", acc.user_id);
  await admin.auth.admin.signOut(acc.user_id, "global").catch(() => undefined);

  await session.supabase.rpc("log_activity", {
    p_action: "password_reset",
    p_entity: "student_accounts",
    p_entity_id: parsed.data.studentId,
    p_student_id: parsed.data.studentId,
    p_details: { kind: "student_portal_account" },
  });
  revalidateStudentPortalPaths(parsed.data.studentId);
  return { ok: true, temporaryPassword: tempPassword };
}
