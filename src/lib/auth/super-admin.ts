import "server-only";
import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { getLocale } from "next-intl/server";
import { forbidden } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";

export interface SuperAdminSession {
  user: User;
  email: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

async function resolveLocale(explicitLocale?: AppLocale): Promise<AppLocale> {
  if (explicitLocale) return explicitLocale;
  const current = await getLocale();
  return routing.locales.includes(current as AppLocale) ? (current as AppLocale) : routing.defaultLocale;
}

export const getSuperAdminSession = cache(async (): Promise<SuperAdminSession | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: row } = await supabase
    .from("super_admins")
    .select("user_id, email")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row) return null;
  return { user, email: row.email, supabase };
});

export async function requireSuperAdmin(options: {
  locale?: AppLocale;
  mode?: "page" | "action";
} = {}): Promise<SuperAdminSession> {
  const session = await getSuperAdminSession();
  if (!session) {
    if (options.mode === "action") throw new Error("FORBIDDEN");
    const locale = await resolveLocale(options.locale);
    redirect({ href: "/login", locale });
    forbidden();
  }
  return session;
}
