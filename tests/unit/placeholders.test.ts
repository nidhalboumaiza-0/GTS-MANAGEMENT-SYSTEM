import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

type Tree = Record<string, unknown>;

const LOCALES: Record<string, Tree> = { fr, en, ar };

function collectPlaceholderPaths(node: Tree, prefix = "", underPlaceholders = false): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(node)) {
    const full = prefix ? `${prefix}.${k}` : k;
    const isPlaceholderBranch = underPlaceholders || k.toLowerCase().includes("placeholder");
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectPlaceholderPaths(v as Tree, full, isPlaceholderBranch));
    } else if (isPlaceholderBranch) {
      keys.push(full);
    }
  }
  return keys.sort();
}

function getPathValue(obj: Tree, dotPath: string): unknown {
  return dotPath.split(".").reduce<unknown>((acc, seg) => {
    if (acc !== null && typeof acc === "object" && seg in acc) return (acc as Tree)[seg];
    return undefined;
  }, obj);
}

function findMissingPlaceholderKeys(trees: Record<string, Tree>): Record<string, string[]> {
  const union = new Set<string>();
  const perLocale = new Map<string, Set<string>>();
  for (const [loc, tree] of Object.entries(trees)) {
    const list = collectPlaceholderPaths(tree);
    perLocale.set(loc, new Set(list));
    for (const key of list) union.add(key);
  }
  const missing: Record<string, string[]> = {};
  for (const loc of Object.keys(trees)) {
    const set = perLocale.get(loc) ?? new Set<string>();
    const diff = [...union].filter((k) => !set.has(k)).sort();
    if (diff.length > 0) missing[loc] = diff;
  }
  return missing;
}

function walkTsxFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkTsxFiles(full));
    else if (entry.name.endsWith(".tsx")) files.push(full);
  }
  return files;
}

const REQUIRED_PLACEHOLDER_KEYS = [
  "auth.login.emailPlaceholder",
  "auth.login.passwordPlaceholder",
  "auth.changePassword.newPasswordPlaceholder",
  "auth.changePassword.confirmPasswordPlaceholder",
  "credentials.fields.emailPlaceholder",
  "credentials.fields.passwordPlaceholder",
  "students.placeholders.firstName",
  "students.placeholders.lastName",
  "students.placeholders.nameAr",
  "students.placeholders.phone",
  "students.placeholders.email",
  "students.placeholders.applicationEmail",
  "students.placeholders.address",
  "students.placeholders.passportNumber",
  "students.placeholders.note",
  "students.dialogs.reassign.assigneePlaceholder",
  "applications.form.selectCountry",
  "applications.form.selectLevel",
  "applications.form.selectProgram",
  "applications.form.selectPlatform",
  "applications.form.searchUniversity",
  "applications.inlineUniversity.namePlaceholder",
  "applications.inlineProgram.namePlaceholder",
  "config.levels.placeholders.nameFr",
  "config.documentTypes.placeholders.nameFr",
  "config.countries.placeholders.nameFr",
  "universities.form.namePlaceholder",
  "universities.studyFields.nameFrPlaceholder",
  "visaScholarships.studentVisa.countryPlaceholder",
];

describe("field placeholders", () => {
  it("defines every placeholder key with non-empty text in fr, en, and ar", () => {
    expect(findMissingPlaceholderKeys(LOCALES)).toEqual({});
    const keys = collectPlaceholderPaths(fr);
    expect(keys.length).toBeGreaterThan(40);

    for (const key of [...new Set([...keys, ...REQUIRED_PLACEHOLDER_KEYS])]) {
      for (const [loc, tree] of Object.entries(LOCALES)) {
        const val = getPathValue(tree, key);
        expect(typeof val, `${loc}.${key} must be string`).toBe("string");
        expect((val as string).trim().length, `${loc}.${key} must not be empty`).toBeGreaterThan(0);
      }
    }
  });

  it("fails detection if a placeholder key is removed in one locale", () => {
    const broken = structuredClone(en) as { auth: { login: Record<string, unknown> } };
    delete broken.auth.login.passwordPlaceholder;
    expect(findMissingPlaceholderKeys({ fr, en: broken as unknown as Tree, ar }).en).toContain(
      "auth.login.passwordPlaceholder",
    );
  });

  it("keeps LTR example values unmirrored across locales", () => {
    for (const loc of ["fr", "en", "ar"] as const) {
      const tree = LOCALES[loc];
      const phone = getPathValue(tree, "students.placeholders.phone") as string;
      const passport = getPathValue(tree, "students.placeholders.passportNumber") as string;
      const email = getPathValue(tree, "students.placeholders.email") as string;
      expect(phone).toMatch(/^\+\d/);
      expect(passport).toMatch(/^[A-Z0-9]+$/);
      expect(email).toContain("@");
      expect(email).not.toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("leaves no empty <SelectValue /> without a placeholder in TSX components", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const offenders: string[] = [];
    for (const file of walkTsxFiles(srcRoot)) {
      const text = fs.readFileSync(file, "utf8");
      if (/<SelectValue\s*\/>/.test(text)) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
