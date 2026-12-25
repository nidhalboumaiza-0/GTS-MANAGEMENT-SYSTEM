import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { InMemoryInboxClient } from "@/features/emails/imap-client";
import { parseRawEmail, resolveSafeEmailDate } from "@/features/emails/parser";
import { runEmailSync } from "@/features/emails/sync";
import { upsertBatchWithFallback } from "@/features/emails/sync-batch";

function makeRaw(uid: number, dateHeader: string): string {
  return [
    `Message-ID: <m19f-${uid}@example.test>`,
    `From: admissions@uni.example.edu`,
    `To: agency-inbox@example.tn`,
    `Subject: Msg ${uid}`,
    `Date: ${dateHeader}`,
    `Content-Type: text/plain; charset="utf-8"`,
    ``,
    `Body ${uid}`,
  ].join("\r\n");
}

function makeAdmin(opts: {
  initialRun?: { uid_validity: number; last_uid: number };
  rejectUids?: Set<number>;
  failAllBulk?: boolean;
  startDays?: number;
}) {
  const runs: Array<Record<string, unknown>> = opts.initialRun
    ? [{ id: "r0", status: "completed", started_at: "2026-12-20T00:00:00Z", ...opts.initialRun }]
    : [];
  const savedUids: number[] = [];

  const client = {
    from(table: string) {
      if (table === "app_settings") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { value: opts.startDays ?? 30 }, error: null }) }) }) };
      }
      if (table === "students" || table === "applications") return { select: async () => ({ data: [], error: null }) };
      if (table === "universities") return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
      if (table === "sync_runs") {
        return {
          insert: (row: Record<string, unknown>) => ({
            select: () => ({ single: async () => { const c = { id: `r${runs.length + 1}`, ...row }; runs.push(c); return { data: { id: c.id }, error: null }; } }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (col: string, val: string) => {
              if (col === "id") { const t = runs.find((r) => r.id === val); if (t) Object.assign(t, patch); return Promise.resolve({ data: null, error: null }); }
              return { lt: () => Promise.resolve({ data: null, error: null }) };
            },
          }),
          select: () => ({ not: () => ({ not: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: [...runs].filter((r) => r.uid_validity != null && r.last_uid != null).reverse()[0] ?? null, error: null }) }) }) }) }) }),
        };
      }
      if (table === "emails") {
        return {
          upsert: (rows: Array<{ imap_uid?: number | null }>) => ({
            select: async () => {
              const hasRejected = opts.failAllBulk || rows.some((r) => opts.rejectUids?.has(r.imap_uid ?? -1));
              if (hasRejected) return { data: null, error: { message: "simulated row/db refusal" } };
              for (const r of rows) if (r.imap_uid != null) savedUids.push(r.imap_uid);
              return { data: rows.map((r) => ({ id: `e-${r.imap_uid}`, student_id: null, is_restricted: false })), error: null };
            },
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;

  return { client, savedUids, runs };
}

describe("Module 19 final — Points 2 & 3 (date fallback, batch fallback, uidValidity lookback)", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("Point 2: invalid / <1990 / >now+2d dates fall back to internalDate, or now if missing", async () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    const internal = new Date("2026-12-22T09:30:00.000Z");

    expect(resolveSafeEmailDate({ headerDate: "Tue, 01 Dec 99999", internalDate: internal, now })).toBe(internal.toISOString());
    expect(resolveSafeEmailDate({ headerDate: "1985-04-10T00:00:00Z", internalDate: internal, now })).toBe(internal.toISOString());
    expect(resolveSafeEmailDate({ headerDate: "2026-12-30T00:00:00Z", internalDate: internal, now })).toBe(internal.toISOString());
    expect(resolveSafeEmailDate({ headerDate: "Tue, 01 Dec 99999", internalDate: null, now })).toBe(now.toISOString());

    const parsed = await parseRawEmail({ raw: makeRaw(25, "Tue, 01 Dec 99999"), internalDate: internal, now });
    expect(parsed.receivedAt).toBe(internal.toISOString());

    const parsedNoInternal = await parseRawEmail({ raw: makeRaw(26, "Tue, 01 Dec 99999"), internalDate: null, now });
    expect(parsedNoInternal.receivedAt).toBe(now.toISOString());
  });

  it("Point 2: 50 emails with #25 rejected by DB saves 49, logs uid=25 only, and advances to 50", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const now = new Date("2026-12-25T12:00:00.000Z");
    const messages = Array.from({ length: 50 }, (_, i) => ({
      uid: i + 1,
      raw: makeRaw(i + 1, i + 1 === 25 ? "Tue, 01 Dec 99999" : "Thu, 24 Dec 2026 10:00:00 +0000"),
      receivedAt: "2026-12-24T10:00:00.000Z",
    }));
    const db = makeAdmin({ rejectUids: new Set([25]) });
    const res = await runEmailSync({ adminClient: db.client, inboxClient: new InMemoryInboxClient({ uidValidity: 500, messages }), batchSize: 20, now });
    expect(res.status).toBe("completed");
    expect(res.fetched).toBe(49);
    expect(res.failed).toBe(1);
    expect(res.lastUid).toBe(50);
    expect(db.savedUids).not.toContain(25);
    expect(warnSpy).toHaveBeenCalledWith("[email-sync] failed storing uid=25");
  });

  it("Point 2: when ALL rows in a batch are refused, stops without advancing checkpoint and marks run failed", async () => {
    const db = makeAdmin({ initialRun: { uid_validity: 500, last_uid: 20 }, failAllBulk: true });
    const rows = [
      { imap_uid: 21, uid_validity: 500, message_id: "<a@t>", sender: "a@t", subject: "A", received_at: "2026-12-24T10:00:00Z" },
      { imap_uid: 22, uid_validity: 500, message_id: "<b@t>", sender: "b@t", subject: "B", received_at: "2026-12-24T10:00:00Z" },
    ];
    const counters = { fetched: 0, matched: 0, unmatched: 0, restricted: 0, failed: 0, lastUid: 20, uidValidity: 500 };
    await expect(upsertBatchWithFallback(db.client, rows, counters)).rejects.toThrow("all 2 refused");

    const now = new Date("2026-12-25T12:00:00.000Z");
    const inbox = new InMemoryInboxClient({ uidValidity: 500, messages: [{ uid: 21, raw: makeRaw(21, "Thu, 24 Dec 2026 10:00:00 +0000"), receivedAt: "2026-12-24T10:00:00.000Z" }] });
    const runRes = await runEmailSync({ adminClient: db.client, inboxClient: inbox, batchSize: 20, now });
    expect(runRes.status).toBe("failed");
    expect(runRes.lastUid).toBe(20);
  });

  it("Point 3: uidValidity change re-applies email_sync_start_days lookback limit", async () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    const db = makeAdmin({ initialRun: { uid_validity: 100, last_uid: 500 }, startDays: 30 });
    const inbox = new InMemoryInboxClient({
      uidValidity: 200, // renumbered!
      messages: [
        { uid: 1, raw: makeRaw(1, "Tue, 01 Sep 2026 10:00:00 +0000"), receivedAt: "2026-09-01T10:00:00.000Z" }, // > 30d old
        { uid: 2, raw: makeRaw(2, "Thu, 24 Dec 2026 10:00:00 +0000"), receivedAt: "2026-12-24T10:00:00.000Z" },
      ],
    });
    const res = await runEmailSync({ adminClient: db.client, inboxClient: inbox, batchSize: 20, now });
    expect(res.status).toBe("completed");
    expect(res.uidValidity).toBe(200);
    expect(res.fetched).toBe(1);
    expect(db.savedUids).toEqual([2]);
  });
});
