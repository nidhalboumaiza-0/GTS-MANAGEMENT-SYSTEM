"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { getStaffSession } from "@/lib/auth";
import { THEME_COOKIE_MAX_AGE, THEME_COOKIE_NAME, THEME_MODES, type ThemeMode } from "./constants";

const themeSchema = z.enum(THEME_MODES);

export async function saveThemePreferenceAction(
  rawMode: unknown,
): Promise<{ ok: boolean; mode?: ThemeMode }> {
  const parsed = themeSchema.safeParse(rawMode);
  if (!parsed.success) return { ok: false };

  const mode = parsed.data;
  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE_NAME, mode, {
    path: "/",
    maxAge: THEME_COOKIE_MAX_AGE,
    sameSite: "lax",
  });

  const session = await getStaffSession();
  if (session) {
    const { error } = await session.supabase
      .from("profiles")
      .update({ theme: mode })
      .eq("id", session.user.id);
    if (error) {
      return { ok: false };
    }
  }

  return { ok: true, mode };
}
