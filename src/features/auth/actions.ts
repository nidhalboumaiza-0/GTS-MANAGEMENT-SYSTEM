"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeThemeMode, THEME_COOKIE_MAX_AGE, THEME_COOKIE_NAME } from "@/lib/theme/constants";
import { checkDbLoginRateLimit, resetDbLoginRateLimit } from "@/lib/auth/db-rate-limit";
import {
  classifyPasswordUpdateError,
  type PasswordChangeErrorKey,
} from "./password-errors";
import {
  changePasswordSchema,
  localeSchema,
  loginSchema,
  type ChangePasswordInput,
  type LoginInput,
} from "./schemas";

const PENDING_PWD_FLAG_COOKIE = "gts_pwd_updated";

export interface AuthActionResult {
  errorKey?:
    | "invalidInput"
    | "invalidCredentials"
    | "accountDisabled"
    | "tooManyAttempts"
    | PasswordChangeErrorKey;
}

async function resolveClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return h.get("x-real-ip")?.trim() || "unknown";
}

function isSupabaseRateLimitError(err: { status?: number; code?: string; message?: string }): boolean {
  const code = (err.code ?? "").toLowerCase();
  const msg = (err.message ?? "").toLowerCase();
  return err.status === 429 || code.includes("rate_limit") || msg.includes("rate limit");
}

async function persistThemeCookieOnLogin(theme: string | null | undefined) {
  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE_NAME, normalizeThemeMode(theme), {
    path: "/",
    maxAge: THEME_COOKIE_MAX_AGE,
    sameSite: "lax",
  });
}

async function resolvePostLoginDestination(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profile: { role: string; agency_id: string; must_change_password: boolean },
): Promise<"/change-password" | "/onboarding" | "/dashboard"> {
  if (profile.must_change_password) return "/change-password";
  if (profile.role !== "admin") return "/dashboard";
  const { data: agency } = await supabase
    .from("agencies")
    .select("onboarding_completed")
    .eq("id", profile.agency_id)
    .maybeSingle();
  return agency && !agency.onboarding_completed ? "/onboarding" : "/dashboard";
}

export async function loginAction(
  input: LoginInput,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { email, password, locale } = parsed.data;
  const ip = await resolveClientIp();
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error && isSupabaseRateLimitError(error)) return { errorKey: "tooManyAttempts" };
    const rate = await checkDbLoginRateLimit({ scope: "staff", email, ip });
    return { errorKey: rate.allowed ? "invalidCredentials" : "tooManyAttempts" };
  }
  await resetDbLoginRateLimit({ scope: "staff", email, ip });

  const { data: superAdmin } = await supabase.from("super_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (superAdmin) redirect({ href: "/super-admin", locale });

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, agency_id, role, is_active, must_change_password, theme")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError || !profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { errorKey: "accountDisabled" };
  }

  await persistThemeCookieOnLogin(profile.theme);
  await supabase.rpc("log_activity", { p_action: "sign_in", p_entity: "profiles", p_entity_id: data.user.id, p_details: {} });
  redirect({ href: await resolvePostLoginDestination(supabase, profile), locale });
  return {};
}

async function runCompletePasswordChange(
  userId: string,
): Promise<{ ok: boolean }> {
  const adminClient = createAdminClient();
  const { error: rpcError } = await adminClient.rpc(
    "complete_password_change",
    { target_user_id: userId },
  );

  if (rpcError) {
    console.error("[auth] complete_password_change RPC failed", {
      userId,
      code: rpcError.code,
      details: rpcError.details,
      message: rpcError.message,
    });
    return { ok: false };
  }

  return { ok: true };
}

async function updatePasswordStep(
  session: StaffSession,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; errorKey: AuthActionResult["errorKey"] }> {
  const cookieStore = await cookies();
  const pendingFlagUserId = cookieStore.get(PENDING_PWD_FLAG_COOKIE)?.value;

  const { error: updateError } = await session.supabase.auth.updateUser({
    password: newPassword,
  });

  if (!updateError) {
    return { ok: true };
  }

  console.error("[auth] auth.updateUser failed during changePasswordAction", {
    userId: session.user.id,
    code: updateError.code,
    status: updateError.status,
    message: updateError.message,
  });

  const classified = classifyPasswordUpdateError(updateError);
  if (
    classified === "passwordSameAsOld" &&
    pendingFlagUserId === session.user.id
  ) {
    return { ok: true };
  }

  return { ok: false, errorKey: classified };
}

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<AuthActionResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some(
      (issue) => issue.message === "passwordMismatch",
    );
    return { errorKey: mismatch ? "passwordMismatch" : "passwordTooShort" };
  }

  const { newPassword, locale } = parsed.data;
  const session = await requireUser({
    locale,
    allowMustChangePassword: true,
    mode: "action",
  });

  const step1 = await updatePasswordStep(session, newPassword);
  if (!step1.ok) {
    return { errorKey: step1.errorKey };
  }

  const cookieStore = await cookies();
  const step2 = await runCompletePasswordChange(session.user.id);
  if (!step2.ok) {
    cookieStore.set(PENDING_PWD_FLAG_COOKIE, session.user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });
    return { errorKey: "passwordUpdateFailed" };
  }

  cookieStore.delete(PENDING_PWD_FLAG_COOKIE);
  redirect({ href: "/dashboard", locale });
  return {};
}

export async function logoutAction(locale: AppLocale): Promise<void> {
  const safeLocale = localeSchema.safeParse(locale).success
    ? locale
    : routing.defaultLocale;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await supabase.rpc("log_activity", {
      p_action: "sign_out",
      p_entity: "profiles",
      p_entity_id: user.id,
      p_details: {},
    });
  }
  await supabase.auth.signOut();
  redirect({ href: "/login", locale: safeLocale });
}
