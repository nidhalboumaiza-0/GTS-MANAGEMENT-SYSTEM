import { describe, expect, it } from "vitest";
import {
  BRAND_COLOR_PRESETS,
  buildBrandThemeCss,
  contrastRatio,
  deriveBrandThemeTokens,
  normalizeHexColor,
} from "@/lib/branding/colors";

describe("White-label SaaS brand color derivation", () => {
  it("normalizes valid hex codes and rejects invalid input safely", () => {
    expect(normalizeHexColor("#047857")).toBe("#047857");
    expect(normalizeHexColor("#ABCDEF")).toBe("#abcdef");
    expect(normalizeHexColor("not-a-color")).toBe("#1d4ed8");
    expect(normalizeHexColor("#fff; } body { color: red")).toBe("#1d4ed8");
  });

  it("produces WCAG AA contrast (>= 4.5:1) for all presets and bright custom colors", () => {
    const testColors = [
      ...BRAND_COLOR_PRESETS.map((p) => p.hex),
      "#facc15", // very bright yellow
      "#22c55e", // bright green
      "#0ea5e9", // bright sky blue
      "#000000", // pure black
    ];

    for (const hex of testColors) {
      const tokens = deriveBrandThemeTokens(hex);
      expect(contrastRatio(tokens.lightPrimary, "#ffffff"), `${hex} light primary on white`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.lightPrimary, tokens.lightForeground), `${hex} light fg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.darkPrimary, "#131c2e"), `${hex} dark primary on surface`).toBeGreaterThanOrEqual(4.5);
      const css = buildBrandThemeCss(hex);
      expect(css).toContain(":root{");
      expect(css).toContain(".dark{");
      expect(css).not.toContain("undefined");
    }
  });
});
