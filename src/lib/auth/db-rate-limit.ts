import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_WINDOW_SECONDS = 15 * 60;
const DEFAULT_LOCK_SECONDS = 15 * 60;

export function hashRateLimitKey(scope: "staff" | "portal", email: string, ip: string): string {
  const raw = `${scope}|${email.trim().toLowerCase()}|${ip.trim() || "unknown"}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function checkDbLoginRateLimit(params: {
  scope: "staff" | "portal";
  email: string;
  ip: string;
  maxAttempts?: number;
}): Promise<{ allowed: boolean; lockedUntil: string | null }> {
  const keyHash = hashRateLimitKey(params.scope, params.email, params.ip);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("check_and_record_login_attempt", {
    p_key_hash: keyHash,
    p_max_attempts: params.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    p_window_seconds: DEFAULT_WINDOW_SECONDS,
    p_lock_seconds: DEFAULT_LOCK_SECONDS,
  });
  if (error || !data || typeof data !== "object") {
    return { allowed: true, lockedUntil: null };
  }
  const row = data as { allowed?: boolean; locked_until?: string | null };
  return {
    allowed: row.allowed !== false,
    lockedUntil: row.locked_until ?? null,
  };
}

export async function resetDbLoginRateLimit(params: {
  scope: "staff" | "portal";
  email: string;
  ip: string;
}): Promise<void> {
  const keyHash = hashRateLimitKey(params.scope, params.email, params.ip);
  await createAdminClient().rpc("reset_login_attempts", { p_key_hash: keyHash });
}
