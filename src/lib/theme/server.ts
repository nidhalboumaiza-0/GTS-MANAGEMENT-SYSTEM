import "server-only";
import type { Viewport } from "next";
import { cookies } from "next/headers";
import { getStaffSession } from "@/lib/auth";
import { normalizeThemeMode, THEME_COOKIE_NAME, type ThemeMode } from "./constants";
import { getThemeBackgroundColors } from "./tokens-css";

export async function getRequestThemePreference(): Promise<ThemeMode> {
  const cookieStore = await cookies();
  const cookieRaw = cookieStore.get(THEME_COOKIE_NAME)?.value;

  const session = await getStaffSession();
  if (session?.profile?.theme) {
    return normalizeThemeMode(session.profile.theme);
  }

  return normalizeThemeMode(cookieRaw);
}

export async function getThemeViewportConfig(): Promise<Pick<Viewport, "themeColor" | "colorScheme">> {
  const mode = await getRequestThemePreference();
  const bg = getThemeBackgroundColors();

  if (mode === "dark") {
    return { colorScheme: "dark", themeColor: bg.dark };
  }
  if (mode === "light") {
    return { colorScheme: "light", themeColor: bg.light };
  }
  return {
    colorScheme: "light dark",
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: bg.light },
      { media: "(prefers-color-scheme: dark)", color: bg.dark },
    ],
  };
}
