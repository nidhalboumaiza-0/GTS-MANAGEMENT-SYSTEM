import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { validateServerEnv } from "@/lib/env";

const VALID_KEY = crypto.randomBytes(32).toString("base64");
const VALID_CRON = "a".repeat(32);

function baseProdEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "https://prodprojectref12345.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fake",
    SUPABASE_SECRET_KEY: "sb_secret_fake",
    CREDENTIALS_ENCRYPTION_KEY: VALID_KEY,
    CRON_SECRET: VALID_CRON,
    ...overrides,
  };
}

describe("B5: server environment validation", () => {
  it("accepts a clean production environment", () => {
    expect(validateServerEnv(baseProdEnv(), { enforceProduction: true })).toEqual({ ok: true, errors: [] });
    expect(validateServerEnv(baseProdEnv({ ANTHROPIC_BASE_URL: "https://api.anthropic.com/v1" }), { enforceProduction: true }).ok).toBe(true);
  });

  it("refuses non-Anthropic ANTHROPIC_BASE_URL in production", () => {
    const res = validateServerEnv(baseProdEnv({ ANTHROPIC_BASE_URL: "https://openrouter.ai/api" }), { enforceProduction: true });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("ANTHROPIC_BASE_URL"))).toBe(true);
    expect(res.errors.join(" ")).not.toContain("openrouter.ai");
  });

  it("refuses missing or short CRON_SECRET in production", () => {
    expect(validateServerEnv(baseProdEnv({ CRON_SECRET: undefined }), { enforceProduction: true }).ok).toBe(false);
    expect(validateServerEnv(baseProdEnv({ CRON_SECRET: "short-secret" }), { enforceProduction: true }).ok).toBe(false);
  });

  it("refuses missing or invalid CREDENTIALS_ENCRYPTION_KEY in production", () => {
    expect(validateServerEnv(baseProdEnv({ CREDENTIALS_ENCRYPTION_KEY: undefined }), { enforceProduction: true }).ok).toBe(false);
    expect(validateServerEnv(baseProdEnv({ CREDENTIALS_ENCRYPTION_KEY: "not-32-bytes" }), { enforceProduction: true }).ok).toBe(false);
  });

  it("refuses the development Supabase project URL in production", () => {
    const res = validateServerEnv(baseProdEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://qefnicuuhtnakbuiujuq.supabase.co" }), { enforceProduction: true });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("development Supabase"))).toBe(true);
  });

  it("never prints secret values in errors", () => {
    const secretVal = "super-secret-value-12345";
    const res = validateServerEnv(baseProdEnv({ CRON_SECRET: secretVal }), { enforceProduction: true });
    expect(res.ok).toBe(false);
    expect(res.errors.join(" ")).not.toContain(secretVal);
  });
});
