export interface BrandColorPreset {
  id: string;
  labelKey: string;
  hex: string;
}

export const BRAND_COLOR_PRESETS: readonly BrandColorPreset[] = [
  { id: "trust-blue", labelKey: "trustBlue", hex: "#1d4ed8" },
  { id: "indigo", labelKey: "indigo", hex: "#4338ca" },
  { id: "emerald", labelKey: "emerald", hex: "#047857" },
  { id: "teal", labelKey: "teal", hex: "#0f766e" },
  { id: "burgundy", labelKey: "burgundy", hex: "#9f1239" },
  { id: "violet", labelKey: "violet", hex: "#6d28d9" },
  { id: "amber", labelKey: "amber", hex: "#b45309" },
  { id: "slate", labelKey: "slate", hex: "#334155" },
] as const;

export const DEFAULT_BRAND_HEX = "#1d4ed8";
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function normalizeHexColor(input: string, fallback = DEFAULT_BRAND_HEX): string {
  const trimmed = input.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function hexToRgb(hex: string): Rgb {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const toByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function mixRgb(a: Rgb, b: Rgb, weightB: number): Rgb {
  const w = Math.max(0, Math.min(1, weightB));
  return {
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  };
}

function linearChannel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function ensureMinContrastOnBg(fgHex: string, bgHex: string, target: Rgb, minRatio = 4.5): string {
  let rgb = hexToRgb(fgHex);
  for (let i = 0; i < 16; i += 1) {
    const candidate = rgbToHex(rgb);
    if (contrastRatio(candidate, bgHex) >= minRatio) return candidate;
    rgb = mixRgb(rgb, target, 0.12);
  }
  return rgbToHex(target);
}

export interface BrandThemeTokens {
  lightPrimary: string;
  lightHover: string;
  lightForeground: string;
  lightSubtle: string;
  lightBorder: string;
  darkPrimary: string;
  darkHover: string;
  darkForeground: string;
  darkSubtle: string;
  darkBorder: string;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const SLATE_950: Rgb = { r: 11, g: 17, b: 32 };
const DARK_SURFACE_HEX = "#131c2e";

export function deriveBrandThemeTokens(rawHex: string): BrandThemeTokens {
  const baseHex = normalizeHexColor(rawHex);
  const base = hexToRgb(baseHex);

  const lightPrimary = ensureMinContrastOnBg(baseHex, "#ffffff", SLATE_950, 4.5);
  const lightPrimaryRgb = hexToRgb(lightPrimary);
  const lightHover = rgbToHex(mixRgb(lightPrimaryRgb, SLATE_950, 0.18));
  const lightForeground = contrastRatio(lightPrimary, "#ffffff") >= 4.5 ? "#ffffff" : "#0f172a";
  const lightSubtle = rgbToHex(mixRgb(lightPrimaryRgb, WHITE, 0.92));
  const lightBorder = rgbToHex(mixRgb(lightPrimaryRgb, WHITE, 0.72));

  const darkSeed = rgbToHex(mixRgb(base, WHITE, 0.35));
  const darkPrimary = ensureMinContrastOnBg(darkSeed, DARK_SURFACE_HEX, WHITE, 4.8);
  const darkPrimaryRgb = hexToRgb(darkPrimary);
  const darkHover = rgbToHex(mixRgb(darkPrimaryRgb, WHITE, 0.2));
  const darkForeground = contrastRatio(darkPrimary, "#0b1120") >= 4.5 ? "#0b1120" : "#ffffff";
  const darkSubtle = rgbToHex(mixRgb(base, SLATE_950, 0.72));
  const darkBorder = rgbToHex(mixRgb(base, SLATE_950, 0.45));

  return {
    lightPrimary, lightHover, lightForeground, lightSubtle, lightBorder,
    darkPrimary, darkHover, darkForeground, darkSubtle, darkBorder,
  };
}

/** Generates safe CSS custom property overrides strictly from validated #RRGGBB hex values. */
export function buildBrandThemeCss(rawHex: string): string {
  const t = deriveBrandThemeTokens(rawHex);
  return [
    `:root{`,
    `--semantic-primary:${t.lightPrimary};`,
    `--semantic-primary-hover:${t.lightHover};`,
    `--semantic-primary-foreground:${t.lightForeground};`,
    `--semantic-primary-subtle:${t.lightSubtle};`,
    `--semantic-primary-border:${t.lightBorder};`,
    `--semantic-ring:${t.lightPrimary};`,
    `--comp-brand-panel-bg:${t.lightPrimary};`,
    `--comp-brand-panel-fg:${t.lightForeground};`,
    `--semantic-chart-1:${t.lightPrimary};`,
    `}`,
    `.dark{`,
    `--semantic-primary:${t.darkPrimary};`,
    `--semantic-primary-hover:${t.darkHover};`,
    `--semantic-primary-foreground:${t.darkForeground};`,
    `--semantic-primary-subtle:${t.darkSubtle};`,
    `--semantic-primary-border:${t.darkBorder};`,
    `--semantic-ring:${t.darkPrimary};`,
    `--comp-brand-panel-bg:${t.darkSubtle};`,
    `--comp-brand-panel-fg:#e2e8f0;`,
    `--semantic-chart-1:${t.darkPrimary};`,
    `}`,
  ].join("");
}
