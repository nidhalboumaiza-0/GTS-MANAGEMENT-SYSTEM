"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createDirectorSchema, type SuperAdminErrorKey } from "./schemas";

function buildAgencySlug(email: string): string {
  const local = email.split("@")[0]?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "agency";
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${local.slice(0, 40)}-${suffix}`;
}

async function provisionAgencyWithProfile(admin: ReturnType<typeof createAdminClient>, userId: string, normalizedEmail: string): Promise<string | null> {
  const agencyRes = await admin
    .from("agencies")
    .insert({ slug: buildAgencySlug(normalizedEmail), name: "New Agency", saas_name: "StudyFlow", primary_color: "#1d4ed8", default_locale: "fr", is_active: true, onboarding_completed: false })
    .select("id")
    .single();
  if (agencyRes.error || !agencyRes.data) return null;

  const agencyId = agencyRes.data.id;
  const profRes = await admin.from("profiles").insert({
    id: userId, agency_id: agencyId, full_name: normalizedEmail.split("@")[0] ?? "Director",
    role: "admin", is_active: true, must_change_password: false,
  });
  if (profRes.error) {
    await admin.from("agencies").delete().eq("id", agencyId);
    return null;
  }
  await admin.rpc("provision_new_agency_defaults", { p_agency_id: agencyId });
  return agencyId;
}

/** ONLY write action available to Super Admin: creates a director with email + password only. */
export async function createDirectorAccountAction(input: {
  email: string;
  password: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; agencyId?: string; userId?: string; errorKey?: SuperAdminErrorKey }> {
  const parsed = createDirectorSchema.safeParse(input);
  if (!parsed.success) return { errorKey: parsed.error.issues[0]?.message === "passwordTooShort" ? "passwordTooShort" : "invalidEmail" };

  await requireSuperAdmin({ locale: parsed.data.locale, mode: "action" });
  const admin = createAdminClient();
  const normalizedEmail = parsed.data.email.toLowerCase();

  const authRes = await admin.auth.admin.createUser({ email: normalizedEmail, password: parsed.data.password, email_confirm: true });
  if (authRes.error || !authRes.data.user) {
    return { errorKey: (authRes.error?.message ?? "").toLowerCase().includes("already") ? "emailExists" : "actionFailed" };
  }

  const userId = authRes.data.user.id;
  const agencyId = await provisionAgencyWithProfile(admin, userId, normalizedEmail);
  if (!agencyId) {
    await admin.auth.admin.deleteUser(userId);
    return { errorKey: "actionFailed" };
  }

  for (const loc of routing.locales) revalidatePath(`/${loc}/super-admin`, "layout");
  return { ok: true, agencyId, userId };
}
