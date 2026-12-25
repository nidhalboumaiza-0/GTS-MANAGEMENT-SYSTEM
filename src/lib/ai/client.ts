import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGroq } from "@ai-sdk/groq";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateText,
  stepCountIs,
  transcribe,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
  type TranscriptionModel,
} from "ai";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { getModelCapabilities } from "./capabilities";
import {
  getAiModelId,
  getAnthropicApiKey,
  getAnthropicBaseUrl,
  getGroqApiKey,
  isAiConfigured,
  isSttConfigured,
  type AiModelRole,
} from "./env";
import { AiNotConfiguredError } from "./errors";
import { estimateAiCostUsd, estimateSttCostUsd, extractTokenUsageBreakdown, type TokenUsageBreakdown } from "./pricing";
import { runQueuedWithBackoff, type RetryPolicyOptions } from "./rate-limit";
import { assertSafeForAi, type AiDocumentMetadata } from "./sensitive-guard";
import { buildModelPromptMessages, executeStructuredCall } from "./structured";
import { checkDailyAiQuota, checkDailyVoiceQuota, checkMonthlyAiBudget, recordAiUsage } from "./usage";

export interface AiCommonOptions {
  feature: string;
  role?: Exclude<AiModelRole, "stt">;
  supabase?: SupabaseClient<Database>;
  userId?: string | null;
  recordSystemUsage?: boolean;
  documents?: AiDocumentMetadata[];
  isRestricted?: boolean;
  aiConsentOn?: string | null;
  offTopic?: boolean;
  skipQuotaCheck?: boolean;
  skipBudgetCheck?: boolean;
  retryPolicy?: RetryPolicyOptions;
  modelOverride?: LanguageModel;
  env?: Record<string, string | undefined>;
}

export interface GenerateAiTextOptions extends AiCommonOptions {
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  tools?: ToolSet;
  maxSteps?: number;
  temperature?: number;
}

export interface GenerateAiStructuredOptions<TSchema extends z.ZodType>
  extends AiCommonOptions {
  schema: TSchema;
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  forceJsonMode?: boolean;
  temperature?: number;
}

export interface TranscribeAiAudioOptions {
  feature: string;
  audio: Uint8Array | Buffer;
  mediaType: string;
  durationSeconds?: number;
  language?: string;
  supabase?: SupabaseClient<Database>;
  userId?: string | null;
  recordSystemUsage?: boolean;
  skipQuotaCheck?: boolean;
  skipBudgetCheck?: boolean;
  retryPolicy?: RetryPolicyOptions;
  modelOverride?: TranscriptionModel;
  env?: Record<string, string | undefined>;
}

function resolveLanguageModel(
  role: Exclude<AiModelRole, "stt">,
  override?: LanguageModel,
  env?: Record<string, string | undefined>,
): { model: LanguageModel; modelId: string } {
  if (override) {
    const id = typeof override === "string" ? override : override.modelId;
    return { model: override, modelId: id };
  }
  if (!isAiConfigured(env)) throw new AiNotConfiguredError();
  const modelId = getAiModelId(role, env);
  if (!modelId) throw new AiNotConfiguredError(`Missing model env var for role "${role}"`);
  const anthropic = createAnthropic({
    apiKey: getAnthropicApiKey(env) ?? undefined,
    baseURL: getAnthropicBaseUrl(env) ?? undefined,
  });
  return { model: anthropic(modelId), modelId };
}

function resolveTranscriptionModel(
  override?: TranscriptionModel,
  env?: Record<string, string | undefined>,
): { model: TranscriptionModel; modelId: string } {
  if (override) {
    const id = typeof override === "string" ? override : override.modelId;
    return { model: override, modelId: id };
  }
  if (!isSttConfigured(env)) throw new AiNotConfiguredError("Groq STT is not configured");
  const modelId = getAiModelId("stt", env);
  if (!modelId) throw new AiNotConfiguredError('Missing model env var for role "stt"');
  const groq = createGroq({ apiKey: getGroqApiKey(env) ?? undefined });
  return { model: groq.transcription(modelId), modelId };
}

async function runQuotas(opts: {
  supabase?: SupabaseClient<Database>;
  userId?: string | null;
  skipBudgetCheck?: boolean;
  skipQuotaCheck?: boolean;
}) {
  if (opts.supabase && !opts.skipBudgetCheck) {
    await checkMonthlyAiBudget(opts.supabase);
  }
  if (opts.supabase && opts.userId && !opts.skipQuotaCheck) {
    await checkDailyAiQuota(opts.supabase, opts.userId);
  }
}

async function trackUsage(params: {
  supabase?: SupabaseClient<Database>;
  userId?: string | null;
  recordSystemUsage?: boolean;
  feature: string;
  modelId: string;
  usage: TokenUsageBreakdown;
  offTopic?: boolean;
}): Promise<number> {
  const costUsd = estimateAiCostUsd({ model: params.modelId, ...params.usage });
  const shouldRecordUser = Boolean(params.supabase && params.userId);
  const shouldRecordSystem = params.recordSystemUsage === true && params.userId === null;
  if (shouldRecordUser || shouldRecordSystem) {
    await recordAiUsage({
      userId: params.userId ?? null,
      feature: params.feature,
      model: params.modelId,
      inputTokens: params.usage.inputTokens,
      outputTokens: params.usage.outputTokens,
      cachedTokens: params.usage.cacheReadTokens,
      costUsd,
      offTopic: params.offTopic,
    });
  }
  return costUsd;
}

export async function generateAiText(opts: GenerateAiTextOptions) {
  assertSafeForAi({ documents: opts.documents, isRestricted: opts.isRestricted, feature: opts.feature, aiConsentOn: opts.aiConsentOn, env: opts.env, data: { system: opts.system, prompt: opts.prompt, messages: opts.messages } });
  const { model, modelId } = resolveLanguageModel(opts.role ?? "fast", opts.modelOverride, opts.env);
  await runQuotas(opts);

  const caps = getModelCapabilities(modelId);
  const maxSteps = Math.min(5, Math.max(1, opts.maxSteps ?? 1));
  const result = await runQueuedWithBackoff(
    () =>
      generateText({
        model,
        ...buildModelPromptMessages(opts),
        tools: opts.tools,
        stopWhen: stepCountIs(maxSteps),
        ...(caps.supportsTemperature && opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        maxRetries: 0,
      }),
    opts.retryPolicy,
  );
  const usage = extractTokenUsageBreakdown(result.totalUsage);
  const costUsd = await trackUsage({ ...opts, modelId, usage });
  return {
    text: result.text,
    steps: result.steps,
    modelId,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cachedTokens: usage.cacheReadTokens,
    costUsd,
  };
}

export async function generateAiStructured<TSchema extends z.ZodType>(
  opts: GenerateAiStructuredOptions<TSchema>,
) {
  assertSafeForAi({ documents: opts.documents, isRestricted: opts.isRestricted, feature: opts.feature, aiConsentOn: opts.aiConsentOn, env: opts.env, data: { system: opts.system, prompt: opts.prompt, messages: opts.messages } });
  const { model, modelId } = resolveLanguageModel(opts.role ?? "fast", opts.modelOverride, opts.env);
  await runQuotas(opts);

  const result = await executeStructuredCall({
    model,
    modelId,
    schema: opts.schema,
    system: opts.system,
    prompt: opts.prompt,
    messages: opts.messages,
    forceJsonMode: opts.forceJsonMode,
    temperature: opts.temperature,
    retryPolicy: opts.retryPolicy,
  });
  const costUsd = await trackUsage({ ...opts, modelId, usage: result.usage });
  return {
    object: result.object,
    mode: result.mode,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    cachedTokens: result.usage.cacheReadTokens,
    costUsd,
    modelId,
  };
}

async function recordSttUsage(opts: TranscribeAiAudioOptions, modelId: string, duration?: number) {
  const sttCost = estimateSttCostUsd({ model: modelId, durationSeconds: duration ?? opts.durationSeconds });
  if ((opts.supabase && opts.userId) || (opts.recordSystemUsage === true && opts.userId === null)) {
    await recordAiUsage({ userId: opts.userId ?? null, feature: opts.feature, model: modelId, inputTokens: sttCost.billedSeconds, outputTokens: 0, cachedTokens: 0, costUsd: sttCost.costUsd });
  }
  return sttCost;
}

export async function transcribeAiAudio(opts: TranscribeAiAudioOptions) {
  assertSafeForAi({ data: { feature: opts.feature, mediaType: opts.mediaType } });
  const { model, modelId } = resolveTranscriptionModel(opts.modelOverride, opts.env);
  if (opts.supabase && !opts.skipBudgetCheck) await checkMonthlyAiBudget(opts.supabase);
  if (opts.supabase && opts.userId && !opts.skipQuotaCheck) await checkDailyVoiceQuota(opts.supabase, opts.userId);
  const result = await runQueuedWithBackoff(
    () => transcribe({ model, audio: opts.audio, maxRetries: 0, providerOptions: opts.language ? { groq: { language: opts.language } } : undefined }),
    opts.retryPolicy,
  );
  const sttCost = await recordSttUsage(opts, modelId, result.durationInSeconds);
  return { text: result.text, language: result.language, durationInSeconds: result.durationInSeconds ?? opts.durationSeconds ?? 0, billedSeconds: sttCost.billedSeconds, costUsd: sttCost.costUsd, modelId };
}
