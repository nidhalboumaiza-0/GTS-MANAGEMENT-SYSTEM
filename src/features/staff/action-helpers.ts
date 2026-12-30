import "server-only";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { StaffSession } from "@/lib/auth";
import { createNotificationsBatch, getAdminRecipientIds } from "@/lib/notifications/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StaffRole } from "./types";

export function mapProfileGuardError(message: string): "cannotDemoteSelf" | "cannotDisableSelf" | "cannotRemoveLastAdmin" | "actionFailed" {
  const lower = message.toLowerCase();
  if (lower.includes("own role")) return "cannotDemoteSelf";
  if (lower.includes("own account")) return "cannotDisableSelf";
  if (lower.includes("last active administrator")) return "cannotRemoveLastAdmin";
  return "actionFailed";
}

export async function notifyStaffRoleChange(params: {
  actorId: string;
  actorName: string;
  targetId: string;
  targetName: string;
  oldRole: StaffRole;
  newRole: StaffRole;
}) {
  if (params.oldRole === params.newRole) return;
  const admin = createAdminClient();
  const adminIds = await getAdminRecipientIds(admin);
  const recipients = new Set<string>([...adminIds, params.targetId]);
  recipients.delete(params.actorId);
  if (recipients.size === 0) return;

  const promoted = params.newRole === "admin";
  const title = promoted
    ? `${params.targetName} nommé(e) administrateur`
    : `Rôle d'administrateur retiré à ${params.targetName}`;
  const body = promoted
    ? `Par ${params.actorName}. Peut voir et modifier tous les dossiers, listes, paramètres et comptes.`
    : `Par ${params.actorName}. L'accès administrateur a été retiré immédiatement.`;

  await createNotificationsBatch(
    admin,
    [...recipients].map((userId) => ({
      userId,
      type: "role_changed" as const,
      title,
      body,
      link: userId === params.targetId ? "/dashboard" : `/staff/${params.targetId}`,
      isImportant: true,
    })),
  );
}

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
