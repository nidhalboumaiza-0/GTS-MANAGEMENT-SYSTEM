import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

interface MemMsg { id: string; thread_id: string; role: string; content: string; tool_calls: unknown; sources: unknown; card_data: unknown; is_interrupted: boolean; created_at: string; }
interface MemThread {
  id: string; user_id: string; title: string; student_id: string | null; summary: string | null;
  summary_until_message_id: string | null; pinned: Array<{ id: string; label: string; value: string; kind: string }>;
  context_tokens: number; last_compacted_at: string | null; is_compacting: boolean; compacting_started_at: string | null;
  updated_at: string; created_at: string;
}

const mem = {
  thread: null as MemThread | null, messages: [] as MemMsg[], seq: 0, compactionFailNext: false,
  requests: [] as Array<{ body: string; isStream: boolean; isCompact: boolean }>, lastSummaryMarker: "CF-9981",
};

function nextId(): string {
  mem.seq += 1;
  return `00000000-0000-4000-8000-${String(mem.seq).padStart(12, "0")}`;
}

function makeQuery(table: string) {
  let op: "select" | "insert" | "update" = "select";
  let payload: Record<string, unknown> | null = null;
  let orFilter = "";
  const eqMap: Record<string, unknown> = {};
  let asc = true;
  let lim = 1000;

  const exec = () => {
    if (table === "chat_threads" && mem.thread) {
      if (op === "update" && payload) {
        if (eqMap.id && eqMap.id !== mem.thread.id) return { data: null, error: null };
        Object.assign(mem.thread, payload);
        return { data: { ...mem.thread }, error: null };
      }
      return { data: { ...mem.thread, students: null }, error: null };
    }
    if (table === "chat_messages") {
      if (op === "insert" && payload) {
        const row: MemMsg = {
          id: nextId(), thread_id: String(payload.thread_id), role: String(payload.role), content: String(payload.content ?? ""),
          tool_calls: payload.tool_calls ?? [], sources: payload.sources ?? [], card_data: payload.card_data ?? null,
          is_interrupted: Boolean(payload.is_interrupted), created_at: new Date(Date.UTC(2026, 11, 25, 10, 0, mem.seq)).toISOString(),
        };
        mem.messages.push(row);
        return { data: row, error: null };
      }
      if (eqMap.id) return { data: mem.messages.find((m) => m.id === eqMap.id) ?? null, error: null };
      let rows = [...mem.messages];
      if (orFilter.includes("created_at.gt.")) {
        const m = orFilter.match(/created_at\.gt\.([^,]+),and\(created_at\.eq\.[^,]+,id\.gt\.([^)]+)\)/);
        if (m) rows = rows.filter((r) => r.created_at > m[1] || (r.created_at === m[1] && r.id > m[2]));
      }
      rows.sort((a, b) => (asc ? a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id) : b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)));
      return { data: rows.slice(0, lim), error: null };
    }
    return { data: null, error: null };
  };

  const chain: Record<string, unknown> = {
    select: () => chain,
    insert: (p: Record<string, unknown>) => { op = "insert"; payload = p; return chain; },
    update: (p: Record<string, unknown>) => { op = "update"; payload = p; return chain; },
    eq: (k: string, v: unknown) => { eqMap[k] = v; return chain; },
    or: (expr: string) => { orFilter = expr; return chain; },
    order: (_k: string, opts?: { ascending?: boolean }) => { asc = opts?.ascending ?? true; return chain; },
    limit: (n: number) => { lim = n; return chain; },
    maybeSingle: async () => exec(),
    single: async () => exec(),
    then: (res: (v: unknown) => void) => res(exec()),
  };
  return chain;
}

const fakeSupabase = { from: (t: string) => makeQuery(t) };

vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ user: { id: "user-1" }, profile: { role: "admin" }, supabase: fakeSupabase }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeSupabase }));
vi.mock("@/features/pdf-forms/fill-service", () => ({ fillStudentPdfForm: vi.fn() }));
vi.mock("@/lib/ai/usage", async (orig) => {
  const actual = await orig<typeof import("@/lib/ai/usage")>();
  return {
    ...actual,
    checkMonthlyAiBudget: async () => ({}),
    checkDailyChatQuota: async () => ({}),
    getAiChatSettings: async () => ({ memoryLimitTokens: 30_000, maxAnswerTokens: 1024, maxDraftTokens: 1024, dailyLimitPerUser: 60 }),
    recordAiUsage: async () => {},
  };
});

import { POST } from "@/app/api/assistant/chat/route";

function sseAnthropicReply(text: string): string {
  const events = [
    ["message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", content: [], model: "claude-haiku-5-5", usage: { input_tokens: 400, output_tokens: 20 } } }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 20 } }],
    ["message_stop", { type: "message_stop" }],
  ];
  return events.map(([ev, data]) => `event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

function resetThread() {
  mem.messages = []; mem.requests = []; mem.seq = 0; mem.compactionFailNext = false;
  mem.thread = {
    id: "11111111-1111-4111-8111-111111111111", user_id: "user-1", title: "Test thread",
    student_id: null, summary: null, summary_until_message_id: null, pinned: [], context_tokens: 0,
    last_compacted_at: null, is_compacting: false, compacting_started_at: null,
    updated_at: new Date().toISOString(), created_at: new Date().toISOString(),
  };
}

describe("A5: POST /api/assistant/chat real HTTP memory & compaction tests", () => {
  let server: http.Server;
  let origBaseUrl: string | undefined;
  let origKey: string | undefined;
  let origFast: string | undefined;

  beforeAll(async () => {
    origBaseUrl = process.env.ANTHROPIC_BASE_URL;
    origKey = process.env.ANTHROPIC_API_KEY;
    origFast = process.env.AI_FAST_MODEL;
    server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        const parsed = JSON.parse(body || "{}") as { stream?: boolean; system?: unknown };
        const sysStr = JSON.stringify(parsed.system ?? "");
        const isCompact = sysStr.includes("Summarize the folded older messages");
        mem.requests.push({ body, isStream: Boolean(parsed.stream), isCompact });
        if (isCompact && mem.compactionFailNext) {
          mem.compactionFailNext = false;
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "forced failure" } }));
          return;
        }
        if (isCompact) {
          const jsonText = JSON.stringify({
            summary: `Condensed memory preserving ${mem.lastSummaryMarker}.`,
            proposedPins: [{ label: "Ref", value: mem.lastSummaryMarker, kind: "ref" }],
          });
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            id: "msg_cmp", type: "message", role: "assistant", model: "claude-haiku-5-5",
            content: [{ type: "text", text: jsonText }], stop_reason: "end_turn",
            usage: { input_tokens: 200, output_tokens: 30 },
          }));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.end(sseAnthropicReply("Réponse OK pour le dossier étudiant."));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const { port } = server.address() as AddressInfo;
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${port}/v1`;
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-local";
    process.env.AI_FAST_MODEL = "claude-haiku-5-5";
  });

  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    if (origBaseUrl === undefined) delete process.env.ANTHROPIC_BASE_URL; else process.env.ANTHROPIC_BASE_URL = origBaseUrl;
    if (origKey === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = origKey;
    if (origFast === undefined) delete process.env.AI_FAST_MODEL; else process.env.AI_FAST_MODEL = origFast;
  });

  beforeEach(() => resetThread());

  async function sendTurn(text: string): Promise<string> {
    const req = new Request("http://localhost/api/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threadId: mem.thread!.id, text, locale: "fr" }),
    });
    const res = await POST(req);
    expect(res).toBeDefined();
    expect(res!.status).toBe(200);
    return res!.text();
  }

  it("1. 15 turns: fact from turn 1 is present in request body on turn 15", async () => {
    mem.lastSummaryMarker = "FACT-TURN-ONE-771";
    await sendTurn("Dossier étudiant Amine: le code unique est FACT-TURN-ONE-771.");
    for (let i = 2; i <= 15; i += 1) {
      await sendTurn(`Question numéro ${i} sur la candidature université France.`);
    }
    const chatReqs = mem.requests.filter((r) => r.isStream);
    expect(chatReqs.length).toBeGreaterThanOrEqual(14);
    expect(chatReqs[chatReqs.length - 1].body).toContain("FACT-TURN-ONE-771");
  });

  it("2. 200 messages: the last 8 messages are present in the Anthropic request body", async () => {
    for (let i = 1; i <= 200; i += 1) {
      mem.messages.push({
        id: nextId(), thread_id: mem.thread!.id, role: i % 2 === 1 ? "user" : "assistant",
        content: `Dossier historique message MARK-${i}`, tool_calls: [], sources: [], card_data: null,
        is_interrupted: false, created_at: new Date(Date.UTC(2026, 11, 25, 9, 0, i)).toISOString(),
      });
    }
    await sendTurn("Quel est le dernier point du dossier étudiant ?");
    const chatReq = mem.requests.find((r) => r.isStream);
    expect(chatReq).toBeDefined();
    for (let i = 193; i <= 200; i += 1) {
      expect(chatReq!.body).toContain(`MARK-${i}`);
    }
  });

  it("3. 3 auto compactions: message 2 fact survives across all 3 compactions", async () => {
    mem.lastSummaryMarker = "MSG2-UNIQUE-CF-9981";
    await sendTurn("Ouverture dossier étudiant France.");
    await sendTurn("Important pour le dossier université: référence MSG2-UNIQUE-CF-9981.");
    for (let i = 3; i <= 38; i += 1) {
      await sendTurn(`Suivi dossier candidature numéro ${i}.`);
    }
    const compactCount = mem.requests.filter((r) => r.isCompact).length;
    expect(compactCount).toBeGreaterThanOrEqual(3);
    const lastChatReq = [...mem.requests].reverse().find((r) => r.isStream);
    expect(lastChatReq!.body).toContain("MSG2-UNIQUE-CF-9981");
  });

  it("4. compaction HTTP 500 failure keeps old summary unchanged", async () => {
    mem.thread!.summary = "OLD-SUMMARY-KEEP-ME-42";
    mem.thread!.summary_until_message_id = null;
    for (let i = 1; i <= 25; i += 1) {
      mem.messages.push({
        id: nextId(), thread_id: mem.thread!.id, role: i % 2 === 1 ? "user" : "assistant",
        content: `Dossier université message ${i}`, tool_calls: [], sources: [], card_data: null,
        is_interrupted: false, created_at: new Date(Date.UTC(2026, 11, 25, 8, 0, i)).toISOString(),
      });
    }
    mem.compactionFailNext = true;
    const rawSse = await sendTurn("Nouvelle question sur le dossier étudiant.");
    expect(mem.thread!.summary).toBe("OLD-SUMMARY-KEEP-ME-42");
    expect(rawSse).toContain('"skipped":"failed"');
  });
});
