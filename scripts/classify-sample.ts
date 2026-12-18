import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { classifyMatchedEmail } from "../src/features/emails/ai/classifier";
import { isAiConfigured } from "../src/lib/ai/env";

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

async function main() {
  loadEnvLocal();
  if (!isAiConfigured()) {
    console.log("ANTHROPIC_API_KEY is not set in .env.local. Configure ANTHROPIC_API_KEY, AI_FAST_MODEL, and AI_STRONG_MODEL to run live classification.");
    process.exit(0);
  }

  const sampleBody =
    process.argv[2] ??
    "Bonjour Nour, suite à l'étude de votre dossier pour le Master Informatique à l'Université de Lyon, nous avons le plaisir de vous informer que votre candidature est acceptée. Veuillez confirmer avant le 2027-04-15.";

  const result = await classifyMatchedEmail({
    context: {
      emailId: "sample-email-id",
      subject: "Décision d'admission — Master Informatique",
      bodyText: sampleBody,
      sender: "admissions@univ-lyon.fr",
      senderName: "Service Admissions Lyon",
      receivedAt: new Date().toISOString(),
      isRestricted: false,
      studentFirstName: "Nour",
      hasVisaFile: false,
      applications: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          universityName: "Université de Lyon",
          programName: "Master Informatique",
          status: "submitted",
        },
      ],
    },
    skipBudgetCheck: true,
  });

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
