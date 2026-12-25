import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});

async function createVoiceUser() {
  const sb = createServiceClient();
  const runId = Date.now();
  const email = `e2e-voice19-${runId}@example.com`;
  const password = `E2e19!${crypto.randomBytes(6).toString("hex")}`;
  const au = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  const userId = au.data.user!.id;
  await sb.from("profiles").insert({ id: userId, full_name: "E2E Voice19", role: "employee", is_active: true, must_change_password: false });
  return { sb, userId, email, password };
}

test.describe("A14: Voice recorder fixes (cursor, typing, cancel, Escape, unmount, permission, lang, no auto-send)", () => {
  test("covers all voice safety cases with fake mic and mocked /api/transcribe", async ({ browser }) => {
    const { sb, userId, email, password } = await createVoiceUser();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["microphone"] });
    let uploadCount = 0;

    try {
      const page = await ctx.newPage();
      await page.route("**/api/transcribe", async (route) => {
        uploadCount += 1;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ text: "bonjour Nour", durationInSeconds: 2, billedSeconds: 10 }),
        });
      });

      await page.goto("/fr/login");
      await page.getByLabel("Adresse e-mail").fill(email);
      await page.getByLabel("Mot de passe").fill(password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.waitForURL("**/fr/dashboard");

      // Open assistant side panel on dashboard
      await page.goto("/fr/assistant");
      const recordBtn = page.getByRole("button", { name: "Dicter" });
      await expect(recordBtn).toBeEnabled({ timeout: 10_000 });

      // A4: Language persistence across reload
      const langSelect = page.getByLabel("Langue de dictée");
      await langSelect.selectOption("ar");
      await page.reload();
      await expect(page.getByLabel("Langue de dictée")).toHaveValue("ar");
      await page.getByLabel("Langue de dictée").selectOption("fr");

      // A3a: Insert at cursor
      const input = page.locator("textarea").first();
      await input.fill("AAA BBB");
      await input.evaluate((el) => {
        (el as HTMLTextAreaElement).focus();
        (el as HTMLTextAreaElement).setSelectionRange(4, 4);
      });
      await recordBtn.click();
      await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
      await page.waitForTimeout(300);
      await page.getByRole("button", { name: "Arrêter" }).click();
      await expect(input).toHaveValue("AAA bonjour Nour BBB");
      const uploadsAfterInsert = uploadCount;
      expect(uploadsAfterInsert).toBe(1);

      // A3b: Text typed during recording is kept
      await input.fill("AAA");
      await page.getByRole("button", { name: "Dicter" }).click();
      await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
      await input.fill("AAA typed during recording");
      await page.waitForTimeout(250);
      await page.getByRole("button", { name: "Arrêter" }).click();
      await expect(input).toHaveValue("AAA typed during recording bonjour Nour");
      expect(uploadCount).toBe(2);

      // Cancel button sends 0 uploads
      await page.getByRole("button", { name: "Dicter" }).click();
      await expect(page.getByRole("button", { name: "Annuler" })).toBeVisible();
      await page.getByRole("button", { name: "Annuler" }).click();
      await page.waitForTimeout(300);
      expect(uploadCount).toBe(2);

      // A1 & A2: Side panel (drawer) tests — Escape, close while recording, close while asking permission
      await page.goto("/fr/dashboard");
      await page.getByRole("button", { name: /Assistant IA/i }).first().click();
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();

      // Escape cancels recording WITHOUT closing drawer
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await expect(drawer.getByRole("button", { name: "Arrêter" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Dicter" })).toBeVisible();
      await page.waitForTimeout(300);
      expect(uploadCount).toBe(2);

      // A1: Close drawer while recording -> 0 uploads
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await expect(drawer.getByRole("button", { name: "Arrêter" })).toBeVisible();
      await drawer.getByRole("button", { name: "Fermer" }).click();
      await expect(drawer).toBeHidden();
      await page.waitForTimeout(500);
      expect(uploadCount).toBe(2);

      // A2: Close drawer while getUserMedia is pending -> 0 live tracks, 0 uploads
      await page.evaluate(() => {
        const w = window as unknown as {
          __origGUM?: typeof navigator.mediaDevices.getUserMedia;
          __liveTracks: MediaStreamTrack[];
          __resolveGUM?: () => void;
        };
        w.__liveTracks = [];
        const orig = w.__origGUM ?? navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        w.__origGUM = orig;
        navigator.mediaDevices.getUserMedia = (constraints) =>
          new Promise((resolve, reject) => {
            w.__resolveGUM = () => {
              orig(constraints).then((stream) => {
                w.__liveTracks.push(...stream.getTracks());
                resolve(stream);
              }, reject);
            };
          });
      });
      await page.getByRole("button", { name: /Assistant IA/i }).first().click();
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await drawer.getByRole("button", { name: "Fermer" }).click();
      await expect(drawer).toBeHidden();
      await page.evaluate(() => {
        const w = window as unknown as { __resolveGUM?: () => void };
        w.__resolveGUM?.();
      });
      await page.waitForTimeout(500);
      const liveCount = await page.evaluate(() => {
        const w = window as unknown as { __liveTracks: MediaStreamTrack[] };
        return w.__liveTracks.filter((t) => t.readyState === "live").length;
      });
      expect(liveCount).toBe(0);
      expect(uploadCount).toBe(2);

      // Point 1: Press Dicter, press Escape while permission is pending, press Dicter again BEFORE first resolves (2s delay) -> 0 live tracks after Arrêter
      await page.evaluate(() => {
        const w = window as unknown as {
          __origGUM: typeof navigator.mediaDevices.getUserMedia;
          __raceTracks: MediaStreamTrack[];
          __raceCall: number;
        };
        w.__raceTracks = [];
        w.__raceCall = 0;
        const orig = w.__origGUM;
        navigator.mediaDevices.getUserMedia = (constraints) => {
          w.__raceCall += 1;
          const callNum = w.__raceCall;
          const delay = callNum === 1 ? 2000 : 150;
          return new Promise((resolve, reject) => {
            setTimeout(() => {
              orig(constraints).then((stream) => {
                w.__raceTracks.push(...stream.getTracks());
                resolve(stream);
              }, reject);
            }, delay);
          });
        };
      });
      await page.getByRole("button", { name: /Assistant IA/i }).first().click();
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await page.waitForTimeout(100);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await expect(drawer.getByRole("button", { name: "Arrêter" })).toBeVisible();
      await page.waitForTimeout(2200);
      await drawer.getByRole("button", { name: "Arrêter" }).click();
      await page.waitForTimeout(400);
      const raceLiveCount = await page.evaluate(() => {
        const w = window as unknown as { __raceTracks: MediaStreamTrack[] };
        return w.__raceTracks.filter((t) => t.readyState === "live").length;
      });
      expect(raceLiveCount).toBe(0);
      expect(uploadCount).toBe(3);
      await drawer.getByRole("button", { name: "Fermer" }).click();
      await expect(drawer).toBeHidden();

      // Permission refused -> shows error alert, 0 uploads
      await page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
      });
      await page.getByRole("button", { name: /Assistant IA/i }).first().click();
      await drawer.getByRole("button", { name: "Dicter" }).click();
      await expect(drawer.getByRole("alert")).toBeVisible();
      expect(uploadCount).toBe(3);

      // No chat message created before clicking Envoyer
      const { count } = await sb.from("chat_threads").select("id", { count: "exact", head: true }).eq("user_id", userId);
      expect(count).toBe(0);
    } finally {
      await ctx.close();
      await sb.from("chat_threads").delete().eq("user_id", userId);
      await sb.from("profiles").delete().eq("id", userId);
      await sb.auth.admin.deleteUser(userId);
    }
  });
});
