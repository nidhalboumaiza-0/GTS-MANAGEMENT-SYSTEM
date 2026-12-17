"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createStaffAuthAndProfile,
  generateTemporaryPassword,
  reassignStaffStudents,
  revalidateStaffRoutes,
} from "./action-helpers";
import {
  createStaffSchema,
  disableStaffSchema,
  enableStaffSchema,
  resetPasswordSchema,
  updateStaffSchema,
  type CreateStaffInput,
  type DisableStaffInput,
  type EnableStaffInput,
  type ResetPasswordInput,
  type UpdateStaffInput,
} from "./schemas";

export type StaffActionErrorKey =
  | "invalidInput"
  | "emailAlreadyExists"
  | "cannotDisableSelf"
  | "cannotDemoteSelf"
  | "invalidReassignTarget"
  | "staffNotFound"
  | "actionFailed";

export interface StaffActionResult {
  ok?: boolean;
  errorKey?: StaffActionErrorKey;
  temporaryPassword?: string;
  targetName?: string;
  targetEmail?: string;
  reassignedCount?: number;
}

export async function createStaffAction(
  input: CreateStaffInput,
): Promise<StaffActionResult> {
  const parsed = createStaffSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { fullName, email, role, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const tempPassword = generateTemporaryPassword();

  const res = await createStaffAuthAndProfile({
    adminClient: createAdminClient(),
    supabase: session.supabase,
    email,
    fullName,
    role,
    tempPassword,
  });

  if (!res.ok) return { errorKey: res.errorKey };

  revalidateStaffRoutes(res.userId);
  return {
    ok: true,
    temporaryPassword: tempPassword,
    targetName: fullName,
    targetEmail: email,
  };
}

export async function updateStaffAction(
  input: UpdateStaffInput,
): Promise<StaffActionResult> {
  const parsed = updateStaffSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { staffId, fullName, role, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  if (staffId === session.user.id && role !== "admin") {
    return { errorKey: "cannotDemoteSelf" };
  }

  const { error } = await session.supabase
    .from("profiles")
    .update({ full_name: fullName, role })
    .eq("id", staffId);

  if (error) return { errorKey: "actionFailed" };

  revalidateStaffRoutes(staffId);
  return { ok: true };
}

export async function resetStaffPasswordAction(
  input: ResetPasswordInput,
): Promise<StaffActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { staffId, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });

  const { data: target, error: targetError } = await session.supabase
    .from("profiles")
    .select("id, full_name")
    .eq("id", staffId)
    .maybeSingle();

  if (targetError || !target) return { errorKey: "staffNotFound" };

  const tempPassword = generateTemporaryPassword();
  const adminClient = createAdminClient();
  const { error: authError } = await adminClient.auth.admin.updateUserById(
    staffId,
    { password: tempPassword },
  );
  if (authError) return { errorKey: "actionFailed" };

  const { error: profileError } = await session.supabase
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", staffId);
  if (profileError) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "password_reset",
    p_entity: "profiles",
    p_entity_id: staffId,
    p_details: { target_name: target.full_name },
  });

  revalidateStaffRoutes(staffId);
  return { ok: true, temporaryPassword: tempPassword, targetName: target.full_name };
}

export async function disableStaffAction(
  input: DisableStaffInput,
): Promise<StaffActionResult> {
  const parsed = disableStaffSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { staffId, reassignToId, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  if (staffId === session.user.id) return { errorKey: "cannotDisableSelf" };

  let reassignedCount = 0;
  if (reassignToId) {
    const reassigned = await reassignStaffStudents({
      supabase: session.supabase,
      fromStaffId: staffId,
      reassignToId,
    });
    if (!reassigned.ok) return { errorKey: reassigned.errorKey };
    reassignedCount = reassigned.reassignedCount;
  }

  const adminClient = createAdminClient();
  const { error: banError } = await adminClient.auth.admin.updateUserById(
    staffId,
    { ban_duration: "876000h" },
  );
  if (banError) return { errorKey: "actionFailed" };

  const { error: profileError } = await session.supabase
    .from("profiles")
    .update({ is_active: false })
    .eq("id", staffId);

  if (profileError) {
    await adminClient.auth.admin.updateUserById(staffId, { ban_duration: "none" });
    return { errorKey: "actionFailed" };
  }

  revalidateStaffRoutes(staffId);
  return { ok: true, reassignedCount };
}

export async function enableStaffAction(
  input: EnableStaffInput,
): Promise<StaffActionResult> {
  const parsed = enableStaffSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { staffId, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const adminClient = createAdminClient();

  const { error: unbanError } = await adminClient.auth.admin.updateUserById(
    staffId,
    { ban_duration: "none" },
  );
  if (unbanError) return { errorKey: "actionFailed" };

  const { error: profileError } = await session.supabase
    .from("profiles")
    .update({ is_active: true })
    .eq("id", staffId);
  if (profileError) return { errorKey: "actionFailed" };

  revalidateStaffRoutes(staffId);
  return { ok: true };
}
