import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { classifyMatchedEmail } from "../src/features/emails/ai/classifier";
import { isAiConfigured } from "../src/lib/ai/env";

interface RealEmailFixture {
  id: string;
  language: string;
  subject: string;
  sender: string;
  senderName: string;
  body: string;
  studentFirstName: string;
  hasVisaFile: boolean;
  applications: Array<{ id: string; universityName: string; programName: string | null; status: string }>;
  expectedType: string;
  expectedAutoApply: boolean;
  notes?: string;
}

interface ClassifyRow {
  id: string;
  lang: string;
  expectedType: string;
  actualType: string;
  typeMatch: boolean;
  confidence: number | null;
  wouldAutoApply: boolean;
  expectedAutoApply: boolean;
  escalated: boolean;
  status: "ok" | "skipped_rate_limit" | "error";
  error?: string;
  proposedActions?: string[];
  summary?: string;
}

function loadEnvLocal() {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /(429|rate[_ ]?limit|overload|too many requests|quota)/i.test(msg);
}

async function classifyWithRetry(fx: RealEmailFixture): Promise<ClassifyRow> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await classifyMatchedEmail({
        context: {
          emailId: fx.id,
          subject: fx.subject,
          bodyText: fx.body,
          sender: fx.sender,
          senderName: fx.senderName,
          receivedAt: new Date().toISOString(),
          isRestricted: false,
          studentFirstName: fx.studentFirstName,
          hasVisaFile: fx.hasVisaFile,
          applications: fx.applications,
        },
        skipBudgetCheck: true,
      });
      const actualType = res.classification.type;
      const confidence = res.classification.confidence;
      const proposedActions = res.classification.proposedChanges.map((c) => c.kind);
      return {
        id: fx.id,
        lang: fx.language,
        expectedType: fx.expectedType,
        actualType,
        typeMatch: actualType === fx.expectedType,
        confidence,
        wouldAutoApply: confidence >= 0.85,
        expectedAutoApply: fx.expectedAutoApply,
        escalated: Boolean(res.escalatedToStrong),
        status: "ok",
        proposedActions,
        summary: res.classification.summary,
      };
    } catch (err) {
      if (isRateLimitError(err)) {
        if (attempt < maxAttempts) {
          console.log(`  [429/overloaded] ${fx.id} attempt ${attempt}/${maxAttempts} — waiting 30s...`);
          await sleep(30_000);
          continue;
        }
        return {
          id: fx.id, lang: fx.language, expectedType: fx.expectedType, actualType: "skipped",
          typeMatch: false, confidence: null, wouldAutoApply: false, expectedAutoApply: fx.expectedAutoApply,
          escalated: false, status: "skipped_rate_limit", error: err instanceof Error ? err.message : String(err),
        };
      }
      return {
        id: fx.id, lang: fx.language, expectedType: fx.expectedType, actualType: "error",
        typeMatch: false, confidence: null, wouldAutoApply: false, expectedAutoApply: fx.expectedAutoApply,
        escalated: false, status: "error", error: err instanceof Error ? err.message.slice(0, 200) : String(err),
      };
    }
  }
  return {
    id: fx.id, lang: fx.language, expectedType: fx.expectedType, actualType: "skipped",
    typeMatch: false, confidence: null, wouldAutoApply: false, expectedAutoApply: fx.expectedAutoApply,
    escalated: false, status: "skipped_rate_limit",
  };
}

async function main() {
  loadEnvLocal();
  if (!isAiConfigured()) {
    console.log("ANTHROPIC_API_KEY is not set in .env.local.");
    process.exit(0);
  }

  const fixturesDir = path.join(process.cwd(), "tests/fixtures/emails-real");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? Number.parseInt(limitArg.split("=")[1], 10) : Infinity;

  if (!fs.existsSync(fixturesDir)) {
    throw new Error(`Missing fixtures directory: ${fixturesDir}`);
  }

  const files = fs.readdirSync(fixturesDir).filter((f) => f.endsWith(".json")).sort().slice(0, limit);
  console.log(`Running real AI classification on ${files.length} fixtures (model fast=${process.env.AI_FAST_MODEL}, strong=${process.env.AI_STRONG_MODEL})...`);

  const rows: ClassifyRow[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const fx = JSON.parse(fs.readFileSync(path.join(fixturesDir, files[i]), "utf8")) as RealEmailFixture;
    process.stdout.write(`[${i + 1}/${files.length}] ${fx.id} ... `);
    const row = await classifyWithRetry(fx);
    rows.push(row);
    console.log(`${row.status} | expected=${row.expectedType} actual=${row.actualType} conf=${row.confidence ?? "-"} esc=${row.escalated}`);
    if (i < files.length - 1) await sleep(10_000);
  }

  const completed = rows.filter((r) => r.status === "ok");
  const matched = completed.filter((r) => r.typeMatch);
  const accuracy = completed.length ? ((matched.length / completed.length) * 100).toFixed(1) : "0.0";
  const outPath = path.join(process.cwd(), "docs/reports/qa-real-ai-results.json");
  fs.writeFileSync(outPath, JSON.stringify({ modelFast: process.env.AI_FAST_MODEL, modelStrong: process.env.AI_STRONG_MODEL, accuracyPercent: Number(accuracy), total: rows.length, completed: completed.length, skipped: rows.filter((r) => r.status === "skipped_rate_limit").length, errors: rows.filter((r) => r.status === "error").length, rows }, null, 2));
  console.log(`\nDone! Completed=${completed.length}/${rows.length}, Type accuracy=${accuracy}%, saved to ${outPath}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
