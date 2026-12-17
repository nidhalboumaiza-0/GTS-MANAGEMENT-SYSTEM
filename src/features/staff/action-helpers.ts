import "server-only";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { StaffSession } from "@/lib/auth";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { StaffRole } from "./types";

export function generateTemporaryPassword(): string {
  const raw = crypto.randomBytes(12).toString("base64url");
  return `Gts!${raw}9`;
}

export function revalidateStaffRoutes(staffId?: string) {
  revalidatePath("/[locale]/staff", "page");
  if (staffId) {
    revalidatePath(`/[locale]/staff/${staffId}`, "page");
  }
}

export async function createStaffAuthAndProfile({
  adminClient,
  supabase,
  email,
  fullName,
  role,
  tempPassword,
}: {
  adminClient: ReturnType<typeof createAdminClient>;
  supabase: StaffSession["supabase"];
  email: string;
  fullName: string;
  role: StaffRole;
  tempPassword: string;
}): Promise<
  { ok: true; userId: string } | { ok: false; errorKey: "emailAlreadyExists" | "actionFailed" }
> {
  const { data: created, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });

  if (createError || !created.user) {
    const msg = createError?.message?.toLowerCase() ?? "";
    const duplicate = msg.includes("already") || msg.includes("exists");
    return { ok: false, errorKey: duplicate ? "emailAlreadyExists" : "actionFailed" };
  }

  const userId = created.user.id;
  const { error: profileError } = await supabase.from("profiles").insert({
    id: userId,
    full_name: fullName,
    role,
    is_active: true,
    must_change_password: true,
  });

  if (profileError) {
    await adminClient.auth.admin.deleteUser(userId);
    return { ok: false, errorKey: "actionFailed" };
  }

  return { ok: true, userId };
}

export async function reassignStaffStudents({
  supabase,
  fromStaffId,
  reassignToId,
}: {
  supabase: StaffSession["supabase"];
  fromStaffId: string;
  reassignToId: string;
}): Promise<
  | { ok: true; reassignedCount: number }
  | { ok: false; errorKey: "invalidReassignTarget" | "actionFailed" }
> {
  if (reassignToId === fromStaffId) {
    return { ok: false, errorKey: "invalidReassignTarget" };
  }

  const { data: recipient, error: recipientError } = await supabase
    .from("profiles")
    .select("id, is_active")
    .eq("id", reassignToId)
    .maybeSingle();

  if (recipientError || !recipient || !recipient.is_active) {
    return { ok: false, errorKey: "invalidReassignTarget" };
  }

  const { data: updatedStudents, error: reassignError } = await supabase
    .from("students")
    .update({ assigned_to: reassignToId })
    .eq("assigned_to", fromStaffId)
    .select("id");

  if (reassignError) {
    return { ok: false, errorKey: "actionFailed" };
  }
  return { ok: true, reassignedCount: updatedStudents?.length ?? 0 };
}
