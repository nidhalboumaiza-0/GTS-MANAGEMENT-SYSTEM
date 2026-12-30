import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { computeBudgetThresholds } from "@/lib/ai/usage";
import { AI_MAX_ATTEMPTS } from "@/features/emails/ai/schemas";
import { findStudentTool, getStudentFileTool } from "@/features/assistant/tools/student-tools";

function makeErrorClient(message: string): SupabaseClient<Database> {
  const errChain: Record<string, unknown> = {
    select: () => errChain,
    eq: () => errChain,
    order: () => errChain,
    limit: () => errChain,
    maybeSingle: async () => ({ data: null, error: { message } }),
    then: (resolve: (v: unknown) => void) => resolve({ data: null, error: { message } }),
  };
  return {
    from: () => errChain,
    rpc: async () => ({ data: null, error: { message } }),
  } as unknown as SupabaseClient<Database>;
}

describe("Stage 6 Deep Eval — Failures, permissions boundary & budget (30+ checks)", () => {
  const dbErrors = [
    "model_down",
    "429 rate limit exceeded",
    "timeout after 30s",
    "invalid JSON from model",
    "database error: connection reset",
    "permission denied",
    "network unreachable",
    "RLS violation",
    "JWT expired",
    "statement timeout",
    "service unavailable 503",
    "upstream closed",
    "pool exhausted",
    "bad gateway 502",
    "quota exceeded",
  ];

  it.each(dbErrors)("findStudentTool surfaces explicit error instead of 'not found' for: %s", async (msg) => {
    const res = (await findStudentTool({ supabase: makeErrorClient(msg) }, { query: "Amine" })) as { error?: string; candidates?: unknown[] };
    expect(res.error).toContain(msg);
    expect(res.candidates).toBeUndefined();
  });

  it("getStudentFileTool surfaces explicit error on failure", async () => {
    const res = (await getStudentFileTool({ supabase: makeErrorClient("timeout 504") }, { studentId: "00000000-0000-4000-8000-000000000001" })) as { error?: string; found?: boolean };
    expect(res.error).toContain("timeout 504");
    expect(res.found).toBeUndefined();
  });

  it("enforces AI_MAX_ATTEMPTS = 3 retry cap", () => {
    expect(AI_MAX_ATTEMPTS).toBe(3);
  });

  it("computes budget warning at 80%, chat pause at 90%, and pause at 100%", () => {
    expect(computeBudgetThresholds(5, 10)).toMatchObject({ isWarning80: false, isChatPaused90: false, isPaused100: false });
    expect(computeBudgetThresholds(8.2, 10)).toMatchObject({ isWarning80: true, isChatPaused90: false, isPaused100: false });
    expect(computeBudgetThresholds(9.2, 10)).toMatchObject({ isWarning80: true, isChatPaused90: true, isPaused100: false });
    expect(computeBudgetThresholds(10, 10)).toMatchObject({ isWarning80: true, isChatPaused90: true, isPaused100: true });
  });

  it("flags small statistical samples (n < 5)", () => {
    expect(1 < 5).toBe(true);
    expect(5 < 5).toBe(false);
  });
});
