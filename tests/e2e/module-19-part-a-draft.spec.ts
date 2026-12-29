import crypto from "node:crypto";
import http from "node:http";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

const FAKE_ANTHROPIC_PORT = 4199;

function startFakeAnthropicServer(draftPayload: Record<string, unknown>): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const bodyRaw = Buffer.concat(chunks).toString("utf8");
      let hasTools = false;
      let toolName = "json";
      try {
        const parsed = JSON.parse(bodyRaw) as { tools?: Array<{ name?: string }> };
        if (Array.isArray(parsed.tools) && parsed.tools.length > 0 && parsed.tools[0]?.name) {
          hasTools = true;
          toolName = parsed.tools[0].name;
        }
      } catch {
        hasTools = false;
      }
      const response = hasTools
        ? {
          id: "msg_fake_19", type: "message", role: "assistant", model: "claude-sonnet-5-5",
          content: [{ type: "tool_use", id: "toolu_19", name: toolName, input: draftPayload }],
          stop_reason: "tool_use", stop_sequence: null,
          usage: { input_tokens: 120, output_tokens: 90 },
        }
        : {
          id: "msg_fake_19", type: "message", role: "assistant", model: "claude-sonnet-5-5",
          content: [{ type: "text", text: JSON.stringify(draftPayload) }],
          stop_reason: "end_turn", stop_sequence: null,
          usage: { input_tokens: 120, output_tokens: 90 },
        };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(response));
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(FAKE_ANTHROPIC_PORT, "127.0.0.1", () => resolve(server));
  });
}

test.describe("A14: Extract university draft via fake local Anthropic server, review checkboxes, save & verify DB", () => {
  test("normalizes fee currency, unticks unverified program, saves docs under Licence and program with level_id", async ({ browser }) => {
    const sb = createServiceClient();
    const runId = Date.now();
    const uniName = `zz_test_draft_uni_${runId}`;
    const email = `e2e-draft19-${runId}@example.com`;
    const password = `E2e19!${crypto.randomBytes(6).toString("hex")}`;
    let userId: string | null = null;
    let createdUniId: string | null = null;

    const server = await startFakeAnthropicServer({
      name: { value: uniName, quote: uniName },
      city: { value: "Lyon", quote: "Lyon" },
      countryName: { value: "France", quote: "France" },
      websiteUrl: { value: "https://example-uni.fr", quote: "https://example-uni.fr" },
      applicationUrl: { value: null, quote: null },
      feeAmount: { value: 120, quote: "120 euros" },
      feeCurrency: { value: "euros", quote: "120 euros" },
      howToApply: { value: "Apply online", quote: "Apply online" },
      languageRequirement: { value: "B2", quote: "B2" },
      requiredDocuments: ["Relevé de notes"],
      levels: ["Licence"],
      studyFields: [],
      programs: [
        { name: "Licence Informatique", level: "Licence", quote: "Licence Informatique" },
        { name: "INVENTED MBA", level: "Master", quote: "Secret unverified MBA sentence" },
      ],
    });

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const au = await sb.auth.admin.createUser({ email, password, email_confirm: true });
      userId = au.data.user!.id;
      await sb.from("profiles").insert({ id: userId, full_name: "E2E Draft19", role: "employee", is_active: true, must_change_password: false });

      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(email);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      await page.goto("/fr/universities/new");
      await page.locator("textarea").first().fill(`${uniName} in Lyon, France. Website https://example-uni.fr. Fee: 120 euros. Apply online. Language B2. Program: Licence Informatique. Required: Relevé de notes.`);
      await page.getByRole("button", { name: /Extraire un brouillon/i }).click();

      // Unverified program is shown with warning and unticked; verified program is ticked
      const inventedBox = page.getByLabel(/INVENTED MBA/i);
      await expect(inventedBox).toBeVisible({ timeout: 15_000 });
      await expect(inventedBox).not.toBeChecked();
      const validProgBox = page.getByLabel(/Licence Informatique/i);
      await expect(validProgBox).toBeChecked();

      await page.getByRole("button", { name: /Enregistrer/i }).click();
      await page.waitForURL(/\/fr\/universities\/[0-9a-f-]{36}$/);
      createdUniId = page.url().split("/").pop() ?? null;
      expect(createdUniId).toBeTruthy();

      // Verify fee is displayed in Fiche établissement
      await expect(page.getByText(/120,00\s*€|120\.00/).filter({ visible: true })).toBeVisible();

      // Verify saved DB rows
      const { data: uniRow } = await sb.from("universities").select("default_fee_amount, fee_currency, required_documents").eq("id", createdUniId!).single();
      expect(uniRow?.default_fee_amount).toBe(12000);
      expect(uniRow?.fee_currency).toBe("EUR");
      const reqDocs = (uniRow?.required_documents ?? {}) as { licence?: string[]; master?: string[] };
      expect(reqDocs.licence ?? []).toContain("Relevé de notes");

      const { data: progRows } = await sb.from("university_programs").select("name, level_id").eq("university_id", createdUniId!);
      expect(progRows?.some((p) => p.name === "Licence Informatique" && p.level_id !== null)).toBe(true);
      expect(progRows?.some((p) => p.name === "INVENTED MBA")).toBe(false);
    } finally {
      await ctx.close();
      server.close();
      if (createdUniId) {
        await sb.from("university_programs").delete().eq("university_id", createdUniId);
        await sb.from("university_levels").delete().eq("university_id", createdUniId);
        await sb.from("university_study_fields").delete().eq("university_id", createdUniId);
        await sb.from("universities").delete().eq("id", createdUniId);
      }
      if (userId) {
        await sb.from("ai_usage").delete().eq("user_id", userId);
        await sb.from("profiles").delete().eq("id", userId);
        await sb.auth.admin.deleteUser(userId);
      }
    }
  });
});
