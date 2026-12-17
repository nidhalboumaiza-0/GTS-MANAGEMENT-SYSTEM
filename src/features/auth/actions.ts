"use server";

import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  localeSchema,
  loginSchema,
  type ChangePasswordInput,
  type LoginInput,
} from "./schemas";

export interface AuthActionResult {
  errorKey?:
    | "invalidInput"
    | "invalidCredentials"
    | "accountDisabled"
    | "passwordMismatch"
    | "passwordTooShort"
    | "passwordUpdateFailed";
}

export async function loginAction(
  input: LoginInput,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { errorKey: "invalidInput" };
  }

  const { email, password, locale } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { errorKey: "invalidCredentials" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, is_active, must_change_password")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { errorKey: "accountDisabled" };
  }

  await supabase.rpc("log_activity", {
    p_action: "sign_in",
    p_entity: "profiles",
    p_entity_id: data.user.id,
    p_details: {},
  });

  if (profile.must_change_password) {
    redirect({ href: "/change-password", locale });
  }

  redirect({ href: "/", locale });
  return {};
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

  const { error: updateError } = await session.supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    return { errorKey: "passwordUpdateFailed" };
  }

  const adminClient = createAdminClient();
  const { error: rpcError } = await adminClient.rpc(
    "complete_password_change",
    { target_user_id: session.user.id },
  );

  if (rpcError) {
    return { errorKey: "passwordUpdateFailed" };
  }

  redirect({ href: "/", locale });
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
