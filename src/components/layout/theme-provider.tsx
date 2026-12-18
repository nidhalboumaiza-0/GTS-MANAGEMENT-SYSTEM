"use client";

import * as React from "react";
import { saveThemePreferenceAction } from "@/lib/theme/actions";
import {
  normalizeThemeMode,
  resolveSystemTheme,
  THEME_COOKIE_MAX_AGE,
  THEME_COOKIE_NAME,
  type ResolvedTheme,
  type ThemeMode,
} from "@/lib/theme/constants";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (next: ThemeMode) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  mode: "system",
  resolved: "light",
  setMode: () => undefined,
});

const listeners = new Set<() => void>();
let clientMode: ThemeMode | null = null;

function setClientMode(next: ThemeMode) {
  clientMode = next;
  listeners.forEach((l) => l());
}

function subscribeMode(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function subscribeSystemDark(callback: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSystemDarkSnapshot(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function persistThemeCookie(mode: ThemeMode) {
  document.cookie = `${THEME_COOKIE_NAME}=${mode}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax`;
}

function syncMetaThemeColor(root: HTMLElement) {
  const bg = window.getComputedStyle(root).getPropertyValue("--color-background").trim();
  if (!bg) return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = bg;
}

function applyThemeToDocument(mode: ThemeMode, resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.themeMode = mode;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  syncMetaThemeColor(root);
}

function useThemeServerAndDomSync(normalizedInitial: ThemeMode, mode: ThemeMode, resolved: ResolvedTheme) {
  const prevInitialRef = React.useRef(normalizedInitial);
  React.useEffect(() => {
    if (prevInitialRef.current !== normalizedInitial) {
      prevInitialRef.current = normalizedInitial;
      setClientMode(normalizedInitial);
    }
  }, [normalizedInitial]);

  React.useEffect(() => {
    persistThemeCookie(mode);
    applyThemeToDocument(mode, resolved);
  }, [mode, resolved]);

  React.useEffect(() => {
    const id = window.requestAnimationFrame(() => document.documentElement.classList.add("theme-ready"));
    return () => window.cancelAnimationFrame(id);
  }, []);
}

export function ThemeProvider({ initialMode, children }: { initialMode: ThemeMode; children: React.ReactNode }) {
  const normalizedInitial = normalizeThemeMode(initialMode);
  const mode = React.useSyncExternalStore(
    subscribeMode,
    () => clientMode ?? normalizedInitial,
    () => normalizedInitial,
  );
  const systemDark = React.useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    () => normalizedInitial === "dark",
  );
  const resolved = resolveSystemTheme(mode, systemDark);
  useThemeServerAndDomSync(normalizedInitial, mode, resolved);

  const setMode = React.useCallback((next: ThemeMode) => {
    const valid = normalizeThemeMode(next);
    setClientMode(valid);
    persistThemeCookie(valid);
    applyThemeToDocument(valid, resolveSystemTheme(valid, getSystemDarkSnapshot()));
    void saveThemePreferenceAction(valid);
  }, []);

  const value = React.useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
