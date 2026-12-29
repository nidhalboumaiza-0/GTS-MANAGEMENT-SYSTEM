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
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      ANTHROPIC_BASE_URL: "http://127.0.0.1:4199/v1",
      ANTHROPIC_API_KEY: "e2e-fake-anthropic-key",
      AI_FAST_MODEL: "claude-haiku-5-5",
      AI_STRONG_MODEL: "claude-sonnet-5-5",
      GROQ_API_KEY: "e2e-mock-only",
      GROQ_STT_MODEL: "whisper-large-v3-turbo",
    },
  },
});
