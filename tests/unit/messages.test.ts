import { describe, expect, it } from "vitest";
import fr from "../../messages/fr.json";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";
import { routing } from "@/i18n/routing";

type MessageTree = Record<string, unknown>;

function collectLeafKeys(obj: MessageTree, prefix = ""): string[] {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value as MessageTree, fullKey));
    } else {
      keys.push(fullKey);
    }
  }

  return keys.sort();
}

function getValueByPath(obj: MessageTree, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, segment) => {
    if (acc !== null && typeof acc === "object" && segment in acc) {
      return (acc as MessageTree)[segment];
    }
    return undefined;
  }, obj);
}

function findMissingKeysByLocale(
  messagesByLocale: Record<string, MessageTree>,
): Record<string, string[]> {
  const allKeys = new Set<string>();
  const keysPerLocale = new Map<string, Set<string>>();

  for (const [locale, tree] of Object.entries(messagesByLocale)) {
    const leafKeys = collectLeafKeys(tree);
    keysPerLocale.set(locale, new Set(leafKeys));
    for (const key of leafKeys) {
      allKeys.add(key);
    }
  }

  const missing: Record<string, string[]> = {};
  for (const locale of Object.keys(messagesByLocale)) {
    const localeSet = keysPerLocale.get(locale) ?? new Set<string>();
    const missingForLocale = Array.from(allKeys)
      .filter((key) => !localeSet.has(key))
      .sort();
    if (missingForLocale.length > 0) {
      missing[locale] = missingForLocale;
    }
  }

  return missing;
}

describe("i18n message files", () => {
  const messagesByLocale: Record<string, MessageTree> = {
    fr,
    en,
    ar,
  };

  it("includes every configured locale", () => {
    expect(Object.keys(messagesByLocale).sort()).toEqual(
      [...routing.locales].sort(),
    );
  });

  it("has identical keys across fr, en, and ar with non-empty string values", () => {
    expect(findMissingKeysByLocale(messagesByLocale)).toEqual({});

    const keys = collectLeafKeys(fr);
    expect(keys.length).toBeGreaterThan(0);

    for (const [locale, tree] of Object.entries(messagesByLocale)) {
      for (const key of keys) {
        const value = getValueByPath(tree, key);
        expect(typeof value, `${locale}.${key} should be a string`).toBe(
          "string",
        );
        expect(
          (value as string).trim().length,
          `${locale}.${key} should not be empty`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("detects when a key is missing in one locale", () => {
    const brokenAr = structuredClone(ar) as Record<string, Record<string, unknown>>;
    delete brokenAr.home.subtitle;

    expect(
      findMissingKeysByLocale({
        fr,
        en,
        ar: brokenAr,
      }),
    ).toEqual({
      ar: ["home.subtitle"],
    });
  });
});
