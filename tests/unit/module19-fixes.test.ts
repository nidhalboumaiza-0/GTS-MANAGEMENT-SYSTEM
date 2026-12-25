import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { InMemoryInboxClient } from "@/features/emails/imap-client";
import { runEmailRetentionJob } from "@/features/emails/retention";
import { runEmailSync } from "@/features/emails/sync";
import { createSupabaseJobLockBackend } from "@/lib/cron/job-lock";

function makeRawEmail(uid: number, dateIso: string): string {
  return [
    `Message-ID: <msg-${uid}@example.test>`,
    `From: admissions@uni.example.edu`,
    `To: agency-inbox@example.tn`,
    `Subject: Status ${uid}`,
    `Date: ${new Date(dateIso).toUTCString()}`,
    `Content-Type: text/plain; charset="utf-8"`,
    ``,
    `Body for message ${uid}`,
  ].join("\r\n");
}

function makeFakeSyncAdmin(opts?: { failAfterBatches?: number; startDays?: number; initialRun?: { uid_validity: number; last_uid: number; status: string } }) {
  const runs: Array<Record<string, unknown>> = opts?.initialRun
    ? [{ id: "run-0", status: opts.initialRun.status, started_at: "2026-12-20T00:00:00.000Z", uid_validity: opts.initialRun.uid_validity, last_uid: opts.initialRun.last_uid }]
    : [];
  const staleUpdates: Array<Record<string, unknown>> = [];
  const storedEmails = new Map<string, Record<string, unknown>>();
  let upsertCalls = 0;

  const client = {
    from(table: string) {
      if (table === "app_settings") return { select: () => ({ eq: (_c: string, k: string) => ({ maybeSingle: async () => ({ data: k === "email_sync_start_days" ? { value: opts?.startDays ?? 30 } : null, error: null }) }) }) };
      if (table === "students" || table === "applications") return { select: async () => ({ data: [], error: null }) };
      if (table === "universities") return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
      if (table === "sync_runs") {
        return {
          insert: (row: Record<string, unknown>) => ({ select: () => ({ single: async () => { const c = { id: `run-${runs.length + 1}`, started_at: new Date().toISOString(), ...row }; runs.push(c); return { data: { id: c.id }, error: null }; } }) }),
          update: (patch: Record<string, unknown>) => ({
            eq: (col: string, val: string) => {
              if (col === "id") { const t = runs.find((r) => r.id === val); if (t) Object.assign(t, patch); return Promise.resolve({ data: null, error: null }); }
              return { lt: () => { staleUpdates.push(patch); return Promise.resolve({ data: null, error: null }); } };
            },
          }),
          select: () => ({ not: () => ({ not: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: [...runs].filter((r) => r.uid_validity != null && r.last_uid != null).reverse()[0] ?? null, error: null }) }) }) }) }) }),
        };
      }
      if (table === "emails") {
        return {
          upsert: (rows: Array<Record<string, unknown>>) => ({
            select: async () => {
              upsertCalls += 1;
              if (opts?.failAfterBatches !== undefined && upsertCalls > opts.failAfterBatches) return { data: null, error: { message: "simulated db interruption" } };
              const inserted: Array<{ id: string; student_id: string | null; is_restricted: boolean }> = [];
              for (const row of rows) {
                const mid = String(row.message_id);
                if (!storedEmails.has(mid)) { storedEmails.set(mid, row); inserted.push({ id: `e-${row.imap_uid}`, student_id: null, is_restricted: false }); }
              }
              return { data: inserted, error: null };
            },
          }),
        };
      }
      throw new Error(`Unexpected table accessed in sync test: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
  return { client, runs, staleUpdates, storedEmails };
}

describe("Module 19 fixes — Points 2, 3, 4", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("Point 2: saves checkpoint after each batch and resumes at UID 81 after cut at 80 (200 msgs)", async () => {
    const now = new Date("2026-12-25T10:00:00.000Z");
    const messages = Array.from({ length: 200 }, (_, i) => ({ uid: i + 1, raw: makeRawEmail(i + 1, "2026-12-24T10:00:00.000Z"), receivedAt: "2026-12-24T10:00:00.000Z" }));
    const inbox = new InMemoryInboxClient({ uidValidity: 777, messages });
    const db = makeFakeSyncAdmin({ failAfterBatches: 4 });
    const first = await runEmailSync({ adminClient: db.client, inboxClient: inbox, batchSize: 20, now });
    expect(first.status).toBe("failed");
    expect(first.lastUid).toBe(80);
    expect(first.fetched).toBe(80);
    expect(db.staleUpdates).toHaveLength(1);

    const db2 = makeFakeSyncAdmin({ initialRun: { uid_validity: 777, last_uid: first.lastUid!, status: "failed" } });
    const fetchedUidCalls: number[][] = [];
    const trackedInbox: typeof inbox = Object.create(inbox);
    trackedInbox.withReadOnlyMailbox = async (fn) => inbox.withReadOnlyMailbox(async (mb) => fn({ ...mb, fetchUids: async (s, o) => { const list = await mb.fetchUids(s, o); fetchedUidCalls.push(list); return list; } }));
    const second = await runEmailSync({ adminClient: db2.client, inboxClient: trackedInbox, batchSize: 20, now });
    expect(second.status).toBe("completed");
    expect(fetchedUidCalls[0]?.[0]).toBe(81);
    expect(second.fetched).toBe(120);
    expect(second.lastUid).toBe(200);
  });

  it("Point 2: counts missing payload UID as failed, logs uid only, and respects email_sync_start_days + deadlineMs", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const now = new Date("2026-12-25T10:00:00.000Z");
    const inbox = new InMemoryInboxClient({
      uidValidity: 888,
      messages: [
        { uid: 1, raw: makeRawEmail(1, "2026-09-01T10:00:00.000Z"), receivedAt: "2026-09-01T10:00:00.000Z" },
        { uid: 2, raw: makeRawEmail(2, "2026-12-20T10:00:00.000Z"), receivedAt: "2026-12-20T10:00:00.000Z" },
        { uid: 3, raw: makeRawEmail(3, "2026-12-21T10:00:00.000Z"), receivedAt: "2026-12-21T10:00:00.000Z" },
      ],
    });
    const missingUidInbox: typeof inbox = Object.create(inbox);
    missingUidInbox.withReadOnlyMailbox = async (fn) => inbox.withReadOnlyMailbox(async (mb) => fn({ ...mb, fetchMessagesByUids: async (uids) => (await mb.fetchMessagesByUids(uids)).filter((p) => p.uid !== 2) }));
    const res = await runEmailSync({ adminClient: makeFakeSyncAdmin({ startDays: 30 }).client, inboxClient: missingUidInbox, batchSize: 20, now });
    expect(res.status).toBe("completed");
    expect(res.fetched).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.lastUid).toBe(3);
    expect(warnSpy).toHaveBeenCalledWith("[email-sync] missing payload for uid=2");

    const paused = await runEmailSync({ adminClient: makeFakeSyncAdmin({ startDays: 30 }).client, inboxClient: inbox, batchSize: 20, now, deadlineMs: Date.now() - 10 });
    expect(paused.status).toBe("completed");
    expect(paused.timeBudgetReached).toBe(true);
    expect(paused.fetched).toBe(0);
  });

  it("Point 3: job-lock treats only PGRST202 as fallback outside production", async () => {
    const prevVercel = process.env.VERCEL_ENV;
    const prevEnforce = process.env.ENFORCE_PROD_ENV_CHECK;
    try {
      delete process.env.VERCEL_ENV;
      delete process.env.ENFORCE_PROD_ENV_CHECK;
      const missingFnAdmin = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "missing" } }) } as unknown as SupabaseClient<Database>;
      expect(await createSupabaseJobLockBackend(missingFnAdmin).tryAcquire("email-sync", "t1", 60)).toBe(true);
      const otherErrAdmin = { rpc: async () => ({ data: null, error: { code: "57014", message: "statement timeout" } }) } as unknown as SupabaseClient<Database>;
      await expect(createSupabaseJobLockBackend(otherErrAdmin).tryAcquire("email-sync", "t1", 60)).rejects.toThrow("57014");
      process.env.VERCEL_ENV = "production";
      await expect(createSupabaseJobLockBackend(missingFnAdmin).tryAcquire("email-sync", "t1", 60)).rejects.toThrow("PGRST202");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = prevVercel;
      if (prevEnforce === undefined) delete process.env.ENFORCE_PROD_ENV_CHECK; else process.env.ENFORCE_PROD_ENV_CHECK = prevEnforce;
    }
  });

  it("Point 4: retention paginates past 600 protected rows to prune 20 ordinary rows and fails closed on lookup error", async () => {
    const dataset = [
      ...Array.from({ length: 600 }, (_, i) => ({ id: `prot-${String(i).padStart(4, "0")}`, review_status: null as string | null, category: "acceptance" })),
      ...Array.from({ length: 20 }, (_, i) => ({ id: `ord-${String(i).padStart(4, "0")}`, review_status: null as string | null, category: "info" })),
    ];
    const prunedIds: string[] = [];
    const makeRetentionAdmin = (failTasksLookup: boolean) => ({
      from(table: string) {
        if (table === "app_settings") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: 12 }, error: null }) }) }) };
        if (table === "emails") {
          return {
            select: () => ({ not: () => ({ lt: () => ({ order: () => ({ order: () => ({ range: async (f: number, t: number) => ({ data: dataset.slice(f, t + 1), error: null }) }) }) }) }) }),
            update: () => ({ in: (_c: string, ids: string[]) => ({ select: async () => { prunedIds.push(...ids); return { data: ids.map((id) => ({ id })), error: null }; } }) }),
          };
        }
        if (table === "email_ai_changes") return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
        return { select: () => ({ in: async () => failTasksLookup ? { data: null, error: { message: "transient lookup failure" } } : { data: [], error: null } }) };
      },
    }) as unknown as SupabaseClient<Database>;

    await expect(runEmailRetentionJob({ admin: makeRetentionAdmin(true), dryRun: false })).rejects.toThrow("student_tasks");
    expect(prunedIds).toHaveLength(0);
    const res = await runEmailRetentionJob({ admin: makeRetentionAdmin(false), dryRun: false });
    expect(res.scannedCount).toBe(620);
    expect(res.skippedLinkedToDecisionCount).toBe(600);
    expect(res.eligibleCount).toBe(20);
    expect(res.prunedCount).toBe(20);
    expect(prunedIds.every((id) => id.startsWith("ord-"))).toBe(true);
  });
});
