import "server-only";

export type AiModelRole = "fast" | "strong" | "stt";

const ROLE_ENV_KEYS: Record<AiModelRole, string> = {
  fast: "AI_FAST_MODEL",
  strong: "AI_STRONG_MODEL",
  stt: "GROQ_STT_MODEL",
};

export interface AiStatusSummary {
  configured: boolean;
  sttConfigured: boolean;
  identityDocumentsAllowed: boolean;
  models: Record<AiModelRole, string | null>;
}

const OFFICIAL_ANTHROPIC_HOST = "api.anthropic.com";

function readTrimmedEnv(
  key: string,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const val = env[key]?.trim();
  return val && val.length > 0 ? val : null;
}

export function getAnthropicApiKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv("ANTHROPIC_API_KEY", env);
}

/** Optional Anthropic-compatible endpoint (e.g. a proxy or gateway for testing). */
export function getAnthropicBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv("ANTHROPIC_BASE_URL", env);
}

export function getGroqApiKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv("GROQ_API_KEY", env);
}

export function isAiConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return getAnthropicApiKey(env) !== null;
}

export function isSttConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return getGroqApiKey(env) !== null;
}

/**
 * Returns the configured model ID solely from AI_FAST_MODEL / AI_STRONG_MODEL / GROQ_STT_MODEL env vars.
 * Never hardcodes model names inside runtime call sites.
 */
export function getAiModelId(
  role: AiModelRole,
  env: Record<string, string | undefined> = process.env,
): string | null {
  return readTrimmedEnv(ROLE_ENV_KEYS[role], env);
}

export function isIdentityAiSwitchEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return readTrimmedEnv("AI_ALLOW_IDENTITY_DOCUMENTS", env)?.toLowerCase() === "true";
}

/** True only when ANTHROPIC_BASE_URL is unset or points strictly to https://api.anthropic.com. */
export function isOfficialAnthropicBaseUrl(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = getAnthropicBaseUrl(env);
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && parsed.hostname.toLowerCase() === OFFICIAL_ANTHROPIC_HOST;
  } catch {
    return false;
  }
}

export function isIdentityAiEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return isIdentityAiSwitchEnabled(env) && isOfficialAnthropicBaseUrl(env);
}

export function getAiStatus(
  env: Record<string, string | undefined> = process.env,
): AiStatusSummary {
  return {
    configured: isAiConfigured(env),
    sttConfigured: isSttConfigured(env),
    identityDocumentsAllowed: isIdentityAiEnabled(env),
    models: {
      fast: getAiModelId("fast", env),
      strong: getAiModelId("strong", env),
      stt: getAiModelId("stt", env),
    },
  };
}
