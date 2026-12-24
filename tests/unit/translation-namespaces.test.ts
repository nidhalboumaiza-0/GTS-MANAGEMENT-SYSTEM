import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

const NAMESPACE_RE = /(?:use|get)Translations\(\s*(?:\{[^}]*?namespace:\s*)?"([\w.]+)"/g;

function listSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

function hasNamespace(messages: unknown, namespace: string): boolean {
  const node = namespace
    .split(".")
    .reduce<unknown>((acc, key) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[key] : undefined), messages);
  return Boolean(node) && typeof node === "object";
}

describe("translation namespaces", () => {
  it("every namespace used in the code exists in fr, en and ar", () => {
    const used = new Set<string>();
    for (const file of listSourceFiles(path.resolve(__dirname, "../../src"))) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(NAMESPACE_RE)) used.add(match[1]!);
    }
    expect(used.size).toBeGreaterThan(50);
    const missing = Object.entries({ fr, en, ar }).flatMap(([locale, messages]) =>
      [...used].filter((ns) => !hasNamespace(messages, ns)).map((ns) => `${locale}: ${ns}`),
    );
    expect(missing).toEqual([]);
  });
});
