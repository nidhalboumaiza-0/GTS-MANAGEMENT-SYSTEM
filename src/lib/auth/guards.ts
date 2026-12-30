import "server-only";
import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { getLocale } from "next-intl/server";
import { forbidden } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type StaffProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "agency_id" | "full_name" | "role" | "is_active" | "must_change_password" | "theme" | "avatar_path"
>;

export interface StaffSession {
  user: User;
  profile: StaffProfile;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

export class AuthError extends Error {
  readonly status: 401 | 403;
  readonly code: "UNAUTHORIZED" | "FORBIDDEN" | "PASSWORD_CHANGE_REQUIRED";

  constructor(
    status: 401 | 403,
    code: "UNAUTHORIZED" | "FORBIDDEN" | "PASSWORD_CHANGE_REQUIRED",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

async function resolveLocale(explicitLocale?: AppLocale): Promise<AppLocale> {
  if (explicitLocale) return explicitLocale;
  const current = await getLocale();
  if (routing.locales.includes(current as AppLocale)) {
    return current as AppLocale;
  }
  return routing.defaultLocale;
}

async function safeSignOut(
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  try {
    await supabase.auth.signOut();
  } catch {
    // Server Components cannot always mutate cookies directly.
  }
}

export const getStaffSession = cache(
  async (): Promise<StaffSession | null> => {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, agency_id, full_name, role, is_active, must_change_password, theme, avatar_path")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile || !profile.is_active) {
      // Do not sign out valid student_accounts or super_admins users who have no profiles row.
      if (!profile) {
        const [{ data: studentAcc }, { data: superAdminRow }] = await Promise.all([
          supabase.rpc("portal_get_session"),
          supabase.from("super_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
        ]);
        if (studentAcc || superAdminRow) return null;
      }
      await safeSignOut(supabase);
      return null;
    }

    return { user, profile, supabase };
  },
);

export interface GuardOptions {
  locale?: AppLocale;
  allowMustChangePassword?: boolean;
  mode?: "page" | "action" | "api";
}

export async function requireUser(
  options: GuardOptions = {},
): Promise<StaffSession> {
  const mode = options.mode ?? "page";
  const session = await getStaffSession();

  if (!session) {
    if (mode === "api") {
      throw new AuthError(401, "UNAUTHORIZED");
    }
    const locale = await resolveLocale(options.locale);
    redirect({ href: "/login", locale });
    throw new AuthError(401, "UNAUTHORIZED");
  }

  if (
    session.profile.must_change_password &&
    !options.allowMustChangePassword
  ) {
    if (mode === "api") {
      throw new AuthError(403, "PASSWORD_CHANGE_REQUIRED");
    }
    const locale = await resolveLocale(options.locale);
    redirect({ href: "/change-password", locale });
    throw new AuthError(403, "PASSWORD_CHANGE_REQUIRED");
  }

  return session;
}

export async function requireAdmin(
  options: GuardOptions = {},
): Promise<StaffSession> {
  const mode = options.mode ?? "page";
  const session = await requireUser(options);

  if (session.profile.role !== "admin") {
    if (mode === "api") {
      throw new AuthError(403, "FORBIDDEN");
    }
    forbidden();
  }

  return session;
}
