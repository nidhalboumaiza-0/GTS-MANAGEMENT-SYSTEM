import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: {
    timeout: 25_000,
  },
  use: {
    baseURL: "http://127.0.0.1:3000",
    channel: "chrome",
    actionTimeout: 20_000,
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3000",
    url: "http://127.0.0.1:3000/fr/login",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
