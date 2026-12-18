import "server-only";

export type AiModelRole = "summary" | "chat" | "stt";

const ROLE_ENV_KEYS: Record<AiModelRole, string> = {
  summary: "GROQ_SUMMARY_MODEL",
  chat: "GROQ_CHAT_MODEL",
  stt: "GROQ_STT_MODEL",
};

export interface AiStatusSummary {
  configured: boolean;
  models: Record<AiModelRole, string | null>;
}

function readTrimmedEnv(
  key: string,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const val = env[key]?.trim();
  return val && val.length > 0 ? val : null;
}

export function getGroqApiKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv("GROQ_API_KEY", env);
}

export function isAiConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return getGroqApiKey(env) !== null;
}

/**
 * Returns the configured model ID solely from GROQ_*_MODEL env vars.
 * Never hardcodes model names inside runtime call sites.
 */
export function getAiModelId(
  role: AiModelRole,
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv(ROLE_ENV_KEYS[role], env);
}

export function getAiStatus(
  env: Record<string, string | undefined> = process.env,
): AiStatusSummary {
  return {
    configured: isAiConfigured(env),
    models: {
      summary: getAiModelId("summary", env),
      chat: getAiModelId("chat", env),
      stt: getAiModelId("stt", env),
    },
  };
}
