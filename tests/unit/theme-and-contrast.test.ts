import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeThemeMode, resolveSystemTheme } from "@/lib/theme/constants";
import { parseTokensFromCss } from "@/lib/theme/tokens-css";

function channelLuminance(byteVal: number): number {
  const v = byteVal / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && entry.name !== "database.types.ts") {
      files.push(full);
    }
  }
  return files;
}

const TEXT_PAIRS: Array<[string, string, number]> = [
  ["--semantic-text", "--semantic-background", 4.5],
  ["--semantic-text", "--semantic-surface", 4.5],
  ["--semantic-text", "--semantic-surface-subtle", 4.5],
  ["--semantic-text-muted", "--semantic-background", 4.5],
  ["--semantic-text-muted", "--semantic-surface", 4.5],
  ["--semantic-primary-foreground", "--semantic-primary", 4.5],
  ["--semantic-primary", "--semantic-surface", 4.5],
  ["--semantic-primary", "--semantic-primary-subtle", 4.5],
  ["--comp-brand-panel-fg", "--comp-brand-panel-bg", 4.5],
  ["--semantic-success-foreground", "--semantic-success", 4.5],
  ["--semantic-warning-foreground", "--semantic-warning", 4.5],
  ["--semantic-danger-foreground", "--semantic-danger", 4.5],
  ["--semantic-info-foreground", "--semantic-info", 4.5],
  ["--semantic-success-fg", "--semantic-success-bg", 4.5],
  ["--semantic-warning-fg", "--semantic-warning-bg", 4.5],
  ["--semantic-danger-fg", "--semantic-danger-bg", 4.5],
  ["--semantic-info-fg", "--semantic-info-bg", 4.5],
  ["--semantic-border-strong", "--semantic-surface", 3.0],
  ["--semantic-ring", "--semantic-surface", 3.0],
  ["--semantic-chart-1", "--semantic-surface", 4.5],
  ["--semantic-chart-2", "--semantic-surface", 4.5],
  ["--semantic-chart-3", "--semantic-surface", 4.5],
  ["--semantic-chart-4", "--semantic-surface", 4.5],
  ["--semantic-chart-5", "--semantic-surface", 4.5],
];

describe("Module 10C: theme tokens, WCAG AA contrast, and token-only source guard", () => {
  const { light, dark } = parseTokensFromCss();

  it("passes WCAG AA contrast ratios on all light and dark token pairs", () => {
    for (const [modeName, tokenMap] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      for (const [fgToken, bgToken, minRatio] of TEXT_PAIRS) {
        const fg = tokenMap.get(fgToken);
        const bg = tokenMap.get(bgToken);
        expect(fg, `${modeName} missing ${fgToken}`).toBeDefined();
        expect(bg, `${modeName} missing ${bgToken}`).toBeDefined();
        const ratio = contrastRatio(fg!, bg!);
        expect(
          ratio,
          `${modeName}: ${fgToken} (${fg}) on ${bgToken} (${bg}) ratio ${ratio.toFixed(2)} < ${minRatio}`,
        ).toBeGreaterThanOrEqual(minRatio);
      }
    }
  });

  it("contains zero hard-coded colors in src/ TypeScript and TSX files", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const forbiddenPattern =
      /(?:bg|text|border|ring|fill|stroke)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+)\b|#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/i;

    const violations: string[] = [];
    for (const file of collectSourceFiles(srcRoot)) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (forbiddenPattern.test(line)) {
          violations.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it("normalizes theme preferences and resolves system mode cleanly", () => {
    expect(normalizeThemeMode("dark")).toBe("dark");
    expect(normalizeThemeMode("light")).toBe("light");
    expect(normalizeThemeMode("system")).toBe("system");
    expect(normalizeThemeMode("unknown")).toBe("system");
    expect(resolveSystemTheme("system", true)).toBe("dark");
    expect(resolveSystemTheme("system", false)).toBe("light");
    expect(resolveSystemTheme("light", true)).toBe("light");
    expect(resolveSystemTheme("dark", false)).toBe("dark");
  });
});
