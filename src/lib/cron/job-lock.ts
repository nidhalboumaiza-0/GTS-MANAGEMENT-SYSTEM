import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export interface JobLockBackend {
  tryAcquire: (jobName: string, ownerToken: string, ttlSeconds: number) => Promise<boolean>;
  release: (jobName: string, ownerToken: string) => Promise<void>;
}

/**
 * In-memory lock backend for tests and single-process runs.
 */
export function createInMemoryJobLockBackend(): JobLockBackend {
  const held = new Map<string, { ownerToken: string; expiresAt: number }>();
  return {
    async tryAcquire(jobName, ownerToken, ttlSeconds) {
      const now = Date.now();
      const existing = held.get(jobName);
      if (existing && existing.expiresAt > now) return false;
      held.set(jobName, { ownerToken, expiresAt: now + ttlSeconds * 1000 });
      return true;
    },
    async release(jobName, ownerToken) {
      const existing = held.get(jobName);
      if (existing?.ownerToken === ownerToken) held.delete(jobName);
    },
  };
}

function isProductionRuntime(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.ENFORCE_PROD_ENV_CHECK === "1";
}

/**
 * Production Postgres lock backend via service_role-only RPCs (`public.job_locks`).
 * Only treats PostgREST code PGRST202 (function missing) as unlocked outside production.
 */
export function createSupabaseJobLockBackend(admin: SupabaseClient<Database>): JobLockBackend {
  return {
    async tryAcquire(jobName, ownerToken, ttlSeconds) {
      const client = admin as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
      };
      const { data, error } = await client.rpc("try_acquire_job_lock", {
        p_job_name: jobName,
        p_owner_token: ownerToken,
        p_ttl_seconds: ttlSeconds,
      });
      if (error) {
        if (error.code === "PGRST202" && !isProductionRuntime()) return true;
        throw new Error(`Failed acquiring job lock (${jobName}): ${error.code ?? "ERR"} ${error.message}`);
      }
      return data === true;
    },
    async release(jobName, ownerToken) {
      const client = admin as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { code?: string; message: string } | null }>;
      };
      await client.rpc("release_job_lock", {
        p_job_name: jobName,
        p_owner_token: ownerToken,
      });
    },
  };
}

export async function withJobLock<T>(params: {
  backend: JobLockBackend;
  jobName: string;
  ttlSeconds?: number;
  run: () => Promise<T>;
}): Promise<{ acquired: true; result: T } | { acquired: false }> {
  const token = crypto.randomUUID();
  const acquired = await params.backend.tryAcquire(params.jobName, token, params.ttlSeconds ?? 360);
  if (!acquired) return { acquired: false };
  try {
    const result = await params.run();
    return { acquired: true, result };
  } finally {
    await params.backend.release(params.jobName, token);
  }
}
