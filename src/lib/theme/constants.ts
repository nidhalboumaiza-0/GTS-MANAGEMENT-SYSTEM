export const THEME_MODES = ["light", "dark", "system"] as const;

export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedTheme = "light" | "dark";

export const THEME_COOKIE_NAME = "NEXT_THEME";
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function normalizeThemeMode(value: unknown): ThemeMode {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "system";
}

export function resolveSystemTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Blocking inline script run before hydration so `system` theme resolves from
 * `prefers-color-scheme` on first paint without any white flash.
 */
export const THEME_BOOTSTRAP_SCRIPT = `
(() => {
  try {
    var root = document.documentElement;
    var mode = root.dataset.themeMode || "system";
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = mode === "dark" || (mode === "system" && prefersDark);
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
  } catch (_) {}
})();
`.trim();
