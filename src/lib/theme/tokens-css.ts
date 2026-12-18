import fs from "node:fs";
import path from "node:path";

function extractCssBlock(css: string, selectorRegex: RegExp): string {
  const match = css.match(selectorRegex);
  return match?.[1] ?? "";
}

function parseDeclarations(block: string): Map<string, string> {
  const vars = new Map<string, string>();
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const m of block.matchAll(re)) {
    const key = m[1]?.trim();
    const val = m[2]?.trim();
    if (key && val) vars.set(key, val);
  }
  return vars;
}

function resolveVarChain(
  raw: string,
  lookup: (name: string) => string | undefined,
  depth = 0,
): string {
  if (depth > 6) return raw;
  const match = raw.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (!match) return raw;
  const target = lookup(match[1]);
  return target ? resolveVarChain(target, lookup, depth + 1) : raw;
}

export interface ParsedThemeTokens {
  light: Map<string, string>;
  dark: Map<string, string>;
}

let cachedTokens: ParsedThemeTokens | null = null;

export function parseTokensFromCss(cssPath?: string): ParsedThemeTokens {
  if (!cssPath && cachedTokens) return cachedTokens;
  const css = cssPath
    ? fs.readFileSync(/*turbopackIgnore: true*/ cssPath, "utf8")
    : fs.readFileSync(path.join(process.cwd(), "src", "styles", "tokens.css"), "utf8");

  const rootVars = parseDeclarations(extractCssBlock(css, /:root\s*\{([\s\S]*?)\n\}/));
  const darkRawVars = parseDeclarations(extractCssBlock(css, /\.dark\s*\{([\s\S]*?)\n\}/));

  const light = new Map<string, string>();
  for (const [k, v] of rootVars) {
    light.set(k, resolveVarChain(v, (name) => rootVars.get(name)));
  }

  const dark = new Map<string, string>(light);
  for (const [k, v] of darkRawVars) {
    dark.set(k, resolveVarChain(v, (name) => darkRawVars.get(name) ?? rootVars.get(name)));
  }

  const result = { light, dark };
  if (!cssPath) cachedTokens = result;
  return result;
}

export function getThemeBackgroundColors(): { light: string; dark: string } {
  const { light, dark } = parseTokensFromCss();
  return {
    light: light.get("--semantic-background") ?? "",
    dark: dark.get("--semantic-background") ?? "",
  };
}
