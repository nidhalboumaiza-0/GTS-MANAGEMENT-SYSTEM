import { z } from "zod";

const DEV_SUPABASE_PROJECT_REF = "qefnicuuhtnakbuiujuq";
const MIN_CRON_SECRET_LENGTH = 32;
const OFFICIAL_ANTHROPIC_HOSTS = new Set(["api.anthropic.com"]);

const optionalUrlSchema = z
  .string()
  .trim()
  .refine((val) => {
    if (!val) return true;
    try {
      const u = new URL(val);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Must be a valid http(s) URL")
  .optional();

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required"),
  SUPABASE_SECRET_KEY: z.string().trim().min(1, "SUPABASE_SECRET_KEY is required"),
  SUPABASE_PROJECT_REF: z.string().trim().optional(),
  SUPABASE_DB_PASSWORD: z.string().trim().optional(),
  CREDENTIALS_ENCRYPTION_KEY: z.string().trim().optional(),
  ANTHROPIC_API_KEY: z.string().trim().optional(),
  ANTHROPIC_BASE_URL: optionalUrlSchema,
  AI_FAST_MODEL: z.string().trim().optional(),
  AI_STRONG_MODEL: z.string().trim().optional(),
  AI_ALLOW_IDENTITY_DOCUMENTS: z.enum(["true", "false", ""]).optional(),
  GROQ_API_KEY: z.string().trim().optional(),
  GROQ_STT_MODEL: z.string().trim().optional(),
  INBOX_EMAIL: z.string().trim().optional(),
  INBOX_APP_PASSWORD: z.string().trim().optional(),
  CRON_SECRET: z.string().trim().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

function isValidBase64Key32(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    return Buffer.from(raw, "base64").byteLength === 32;
  } catch {
    return false;
  }
}

function isOfficialAnthropicBaseUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && OFFICIAL_ANTHROPIC_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function collectProductionErrors(parsed: ServerEnv): string[] {
  const issues: string[] = [];
  if (parsed.ANTHROPIC_BASE_URL && !isOfficialAnthropicBaseUrl(parsed.ANTHROPIC_BASE_URL)) {
    issues.push("ANTHROPIC_BASE_URL must be empty or point to https://api.anthropic.com in production");
  }
  if (!parsed.CRON_SECRET || parsed.CRON_SECRET.length < MIN_CRON_SECRET_LENGTH) {
    issues.push(`CRON_SECRET must be set and at least ${MIN_CRON_SECRET_LENGTH} characters in production`);
  }
  if (!isValidBase64Key32(parsed.CREDENTIALS_ENCRYPTION_KEY)) {
    issues.push("CREDENTIALS_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key in production");
  }
  if (parsed.NEXT_PUBLIC_SUPABASE_URL.includes(DEV_SUPABASE_PROJECT_REF)) {
    issues.push("NEXT_PUBLIC_SUPABASE_URL must not point to the development Supabase project in production");
  }
  return issues;
}

export interface EnvValidationResult {
  ok: boolean;
  errors: string[];
}

/**
 * B5: Single source of truth validating every server environment variable at startup.
 * Never includes secret values in error messages.
 */
export function validateServerEnv(
  rawEnv: Record<string, string | undefined> = process.env,
  opts?: { enforceProduction?: boolean },
): EnvValidationResult {
  const normalized = Object.fromEntries(
    Object.entries(rawEnv).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
  const parsed = serverEnvSchema.safeParse(normalized);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`);
    return { ok: false, errors };
  }
  const enforceProd = opts?.enforceProduction ?? (parsed.data.NODE_ENV === "production" && rawEnv.NEXT_PHASE !== "phase-production-build");
  if (!enforceProd) return { ok: true, errors: [] };

  const prodErrors = collectProductionErrors(parsed.data);
  return { ok: prodErrors.length === 0, errors: prodErrors };
}

export function assertValidServerEnv(rawEnv: Record<string, string | undefined> = process.env): void {
  const result = validateServerEnv(rawEnv);
  if (!result.ok) {
    throw new Error(`Invalid environment configuration:\n- ${result.errors.join("\n- ")}`);
  }
}
