import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { runEmailRetentionJob } from "@/features/emails/retention";
import { createInMemoryJobLockBackend, withJobLock } from "@/lib/cron/job-lock";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

describe("B4: Vercel Schedules, job concurrency lock, and retention protection", () => {
  it("vercel.json uses modern Schedules (not legacy crons) with GET and Africa/Tunis", () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), "vercel.json"), "utf8");
    const cfg = JSON.parse(raw) as {
      crons?: unknown;
      regions?: string[];
      schedules?: Record<string, { path: string; schedule: string; timezone: string; requestMethod: string }>;
    };
    expect(cfg.crons).toBeUndefined();
    expect(cfg.regions).toContain("dub1");
    expect(cfg.schedules).toBeTruthy();
    for (const entry of Object.values(cfg.schedules!)) {
      expect(entry.timezone).toBe("Africa/Tunis");
      expect(entry.requestMethod).toBe("GET");
    }
    expect(Object.values(cfg.schedules!).some((e) => e.path === "/api/jobs/sync")).toBe(true);
    expect(Object.values(cfg.schedules!).some((e) => e.path === "/api/jobs/reminders")).toBe(true);
    expect(Object.values(cfg.schedules!).some((e) => e.path.startsWith("/api/jobs/retention"))).toBe(true);
  });

  it("two concurrent calls process an email ONLY once", async () => {
    const backend = createInMemoryJobLockBackend();
    let processedCount = 0;

    const runOnce = () =>
      withJobLock({
        backend,
        jobName: "email-sync",
        ttlSeconds: 60,
        run: async () => {
          await new Promise((r) => setTimeout(r, 40));
          processedCount += 1;
          return "done";
        },
      });

    const [a, b] = await Promise.all([runOnce(), runOnce()]);
    expect(processedCount).toBe(1);
    expect([a.acquired, b.acquired].filter(Boolean)).toHaveLength(1);

    // After release, a subsequent run acquires cleanly
    const c = await runOnce();
    expect(c.acquired).toBe(true);
    expect(processedCount).toBe(2);
  });

  it("retention job supports dry-run and NEVER prunes emails linked to a student decision", async () => {
    let prunedIds: string[] = [];
    const fakeAdmin = {
      from: (table: string) => {
        if (table === "app_settings") {
          return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: 12 } }) }) }) };
        }
        if (table === "emails") {
          return {
            select: () => ({
              not: () => ({
                lt: () => ({
                  order: () => ({
                    order: () => ({
                      range: async () => ({
                        data: [
                          { id: "e-old-info", review_status: null, category: "info" },
                          { id: "e-decision-cat", review_status: null, category: "acceptance" },
                          { id: "e-linked-change", review_status: null, category: "info" },
                          { id: "e-confirmed", review_status: "confirmed", category: "other" },
                        ],
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
            update: () => ({
              in: (_col: string, ids: string[]) => {
                prunedIds = ids;
                return { select: async () => ({ data: ids.map((id) => ({ id })), error: null }) };
              },
            }),
          };
        }
        if (table === "email_ai_changes") {
          return { select: () => ({ in: async () => ({ data: [{ email_id: "e-linked-change" }], error: null }) }) };
        }
        return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
      },
    } as unknown as SupabaseClient<Database>;

    const dry = await runEmailRetentionJob({ admin: fakeAdmin, now: new Date("2026-12-25T02:00:00Z"), dryRun: true });
    expect(dry.eligibleCount).toBe(1);
    expect(dry.skippedLinkedToDecisionCount).toBe(3);
    expect(dry.prunedCount).toBe(0);
    expect(prunedIds).toEqual([]);

    const live = await runEmailRetentionJob({ admin: fakeAdmin, now: new Date("2026-12-25T02:00:00Z"), dryRun: false });
    expect(live.prunedCount).toBe(1);
    expect(prunedIds).toEqual(["e-old-info"]);
  });
});
