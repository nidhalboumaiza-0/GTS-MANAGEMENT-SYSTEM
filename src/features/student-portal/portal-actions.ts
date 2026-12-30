"use server";

import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { checkDbLoginRateLimit, resetDbLoginRateLimit } from "@/lib/auth/db-rate-limit";
import { createClient } from "@/lib/supabase/server";
import { portalChangePasswordSchema, portalLoginSchema } from "./schemas";

export interface PortalAuthResult {
  errorKey?: "invalidCredentials" | "tooManyAttempts" | "invalidInput" | "passwordMismatch" | "actionFailed";
}

async function resolveClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0]?.trim() || "unknown" : h.get("x-real-ip")?.trim() || "unknown";
}

/** Uniform login error regardless of unknown email, wrong password, disabled account, or staff account. */
export async function portalLoginAction(input: {
  email: string;
  password: string;
  locale: AppLocale;
}): Promise<PortalAuthResult> {
  const parsed = portalLoginSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidCredentials" };

  const ip = await resolveClientIp();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    const rate = await checkDbLoginRateLimit({ scope: "portal", email: parsed.data.email, ip });
    return { errorKey: rate.allowed ? "invalidCredentials" : "tooManyAttempts" };
  }

  const { data: sessionData, error: sessionErr } = await supabase.rpc("portal_get_session");
  if (sessionErr || !sessionData) {
    await supabase.auth.signOut();
    return { errorKey: "invalidCredentials" };
  }

  await resetDbLoginRateLimit({ scope: "portal", email: parsed.data.email, ip });
  const row = sessionData as { mustChangePassword?: boolean };
  if (row.mustChangePassword) {
    redirect({ href: "/portal/account?first=1", locale: parsed.data.locale });
  }
  redirect({ href: "/portal", locale: parsed.data.locale });
  return {};
}

export async function portalChangePasswordAction(input: {
  password: string;
  confirmPassword: string;
  locale: AppLocale;
}): Promise<PortalAuthResult & { ok?: boolean }> {
  const parsed = portalChangePasswordSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const supabase = await createClient();
  const { data: sessionData, error: sessionErr } = await supabase.rpc("portal_get_session");
  if (sessionErr || !sessionData) return { errorKey: "actionFailed" };

  const { error: pwdErr } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (pwdErr) return { errorKey: "actionFailed" };

  const { error: rpcErr } = await supabase.rpc("portal_complete_password_change");
  if (rpcErr) return { errorKey: "actionFailed" };

  return { ok: true };
}

export async function portalSignOutAction(input: { scope?: "local" | "global"; locale: AppLocale }) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: input.scope ?? "local" });
  redirect({ href: "/portal/login", locale: input.locale });
}
