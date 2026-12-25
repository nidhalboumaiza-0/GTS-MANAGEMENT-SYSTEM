import crypto from "node:crypto";
import zlib from "node:zlib";
import { expect, test } from "@playwright/test";
import { createServiceClient } from "./helpers/staff-audit-setup";

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeSolidPng(width = 64, height = 64): Buffer {
  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x += 1) {
      const idx = y * rowSize + 1 + x * 4;
      raw[idx] = 30;
      raw[idx + 1] = 100;
      raw[idx + 2] = 200;
      raw[idx + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function createAdminUser(email: string, password: string, fullName: string) {
  const adminService = createServiceClient();
  const { data, error } = await adminService.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message ?? "createUser failed");
  const { error: profErr } = await adminService.from("profiles").insert({
    id: data.user.id,
    full_name: fullName,
    role: "admin",
    is_active: true,
    must_change_password: false,
  });
  if (profErr) {
    await adminService.auth.admin.deleteUser(data.user.id);
    throw new Error(profErr.message);
  }
  return data.user.id;
}

test.describe("Module 10B: student photo, visual dashboard, statistics, command palette, and header", () => {
  test("covers photo crop/avatar, dashboard donut click, statistics period/funnel, palette shortcuts, and 390px phone header", async ({
    browser,
  }) => {
    const runId = Date.now();
    const adminEmail = `e2e-m10b-adm-${runId}@example.com`;
    const password = `M10bPass!${crypto.randomBytes(6).toString("hex")}`;
    const adminService = createServiceClient();
    const createdStudentIds: string[] = [];

    const [adminId, franceRes, licenceRes, univRes] = await Promise.all([
      createAdminUser(adminEmail, password, `Admin M10B ${runId}`),
      adminService.from("countries").select("id").eq("code", "fr").single(),
      adminService.from("levels").select("id").eq("code", "licence").single(),
      adminService.from("universities").select("id, name").eq("is_active", true).limit(1).single(),
    ]);

    const phoneDigits = `29${String(runId).slice(-6)}`;
    const { data: student } = await adminService
      .from("students")
      .insert({
        first_name: "Seif",
        last_name: `Photo${runId}`,
        name_ar: "سيف الدين",
        phone: `+216 ${phoneDigits}`,
        country_id: franceRes.data!.id,
        level_id: licenceRes.data!.id,
        created_by: adminId,
        assigned_to: adminId,
      })
      .select("id")
      .single();
    createdStudentIds.push(student!.id);

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });

    try {
      const page = await ctx.newPage();
      await page.goto("/fr/login");
      await page.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await page.getByLabel(/Mot de passe/i).fill(password);
      await page.getByRole("button", { name: /Se connecter/i }).click();
      await page.waitForURL("**/fr/dashboard");

      // "/" redirects directly to dashboard; no Home or Aperçu UI links in sidebar
      await page.goto("/");
      await page.waitForURL("**/fr/dashboard");
      await expect(page.getByRole("link", { name: "Accueil", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Aperçu UI", exact: true })).toHaveCount(0);

      // 1. Upload & crop a student photo, confirm avatar <img> in header, list, and palette
      await page.goto(`/fr/students/${student!.id}`);
      const fileChooserPromise = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: /Ajouter une photo de profil/i }).click();
      await page.getByRole("menuitem", { name: /Choisir une photo/i }).click();
      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles({ name: "face.png", mimeType: "image/png", buffer: makeSolidPng() });

      const cropDialog = page.getByRole("dialog");
      await expect(cropDialog.getByRole("heading", { name: /Recadrer la photo/i })).toBeVisible();
      await cropDialog.getByRole("button", { name: /Enregistrer la photo/i }).click();
      await expect(page.getByText(/Photo de profil enregistrée/i).filter({ visible: true }).first()).toBeVisible();
      await expect(page.locator(`img[alt="Seif Photo${runId}"]`).first()).toBeVisible();

      await page.goto("/fr/students");
      await expect(page.locator(`tbody img[alt="Seif Photo${runId}"]`).first()).toBeVisible();

      // 2. Command Palette: "/" and Ctrl+K shortcuts, Arabic name, phone digits, avatar visible, university & page keyboard navigation
      await page.getByRole("heading", { name: /Étudiants/i, level: 1 }).click();
      await page.keyboard.press("/");
      const paletteInput = page.getByRole("combobox", { name: /Recherche globale/i });
      await expect(paletteInput).toBeFocused();
      await paletteInput.fill("سيف الدين");
      const listbox = page.getByRole("listbox", { name: /Recherche globale/i });
      await expect(listbox.getByText(`Seif Photo${runId}`).filter({ visible: true }).first()).toBeVisible();
      await expect(listbox.locator(`img[alt="Seif Photo${runId}"]`).first()).toBeVisible();

      await paletteInput.fill(phoneDigits);
      await expect(listbox.getByText(`Seif Photo${runId}`).filter({ visible: true }).first()).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(paletteInput).toHaveCount(0);

      await page.keyboard.press("Control+k");
      await expect(paletteInput).toBeFocused();
      if (univRes.data?.name) {
        await paletteInput.fill(univRes.data.name.slice(0, 10));
        await expect(listbox.getByText(univRes.data.name).filter({ visible: true }).first()).toBeVisible();
        await page.keyboard.press("Enter");
        await page.waitForURL(`**/fr/universities/${univRes.data.id}`);
      }

      // Open page via Ctrl+K keyboard
      await page.keyboard.press("Control+k");
      await page.getByRole("combobox", { name: /Recherche globale/i }).fill("Statistiques");
      await expect(page.getByRole("listbox", { name: /Recherche globale/i }).getByText("Statistiques").filter({ visible: true }).first()).toBeVisible();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/fr/statistics");

      // 3. Dashboard country legend click -> matching filtered student list
      await page.goto("/fr/dashboard");
      const countryFigure = page.locator("figure", { hasText: /Étudiants par pays/i });
      const frLink = countryFigure.locator('a[href*="/students?country=fr"]').first();
      await expect(frLink).toBeVisible();
      await frLink.click();
      await page.waitForURL("**/fr/students?country=fr");
      await expect(page.getByText(`Seif Photo${runId}`).filter({ visible: true }).first()).toBeVisible();

      // 4. Statistics: period preset, compare switch, funnel click -> matching list
      await page.goto("/fr/statistics");
      await expect(page.getByRole("heading", { name: "Statistiques" })).toBeVisible();
      await page.getByRole("button", { name: "3 derniers mois" }).click();
      await page.waitForURL(/preset=last_3m/);
      await page.getByRole("switch", { name: /Comparer avec la période précédente/i }).click();
      await page.waitForURL(/compare=1/);

      const funnelFigure = page.locator("figure", { hasText: /Entonnoir de conversion/i });
      await funnelFigure.locator('a[href*="/students"]').first().click();
      await page.waitForURL("**/fr/students**");

      // 5. Phone size 390px layout + compact language menu -> Arabic RTL cleanly without horizontal overflow
      const phonePage = await phoneCtx.newPage();
      await phonePage.goto("/fr/login");
      await phonePage.getByLabel(/Adresse e-mail/i).fill(adminEmail);
      await phonePage.getByLabel(/Mot de passe/i).fill(password);
      await phonePage.getByRole("button", { name: /Se connecter/i }).click();
      await phonePage.waitForURL("**/fr/dashboard");

      const overflowFr = await phonePage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflowFr).toBe(false);

      await phonePage.getByRole("button", { name: /Langue|Language|اللغة/i }).click();
      await expect(phonePage.getByRole("menuitemradio", { name: "Français" })).toBeVisible();
      await expect(phonePage.getByRole("menuitemradio", { name: "English" })).toBeVisible();
      await phonePage.getByRole("menuitemradio", { name: "العربية" }).click();
      await phonePage.waitForURL("**/ar/dashboard");
      await expect(phonePage.locator("html")).toHaveAttribute("dir", "rtl");
      const overflowAr = await phonePage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflowAr).toBe(false);
    } finally {
      await ctx.close();
      await phoneCtx.close();
      const { data: photoRow } = await adminService.from("students").select("photo_path").eq("id", student!.id).maybeSingle();
      if (photoRow?.photo_path) await adminService.storage.from("student-files").remove([photoRow.photo_path]);
      if (createdStudentIds.length) await adminService.from("students").delete().in("id", createdStudentIds);
      await adminService.from("profiles").delete().eq("id", adminId);
      await adminService.auth.admin.deleteUser(adminId);
    }
  });
});
