import "server-only";
import {
  generateText,
  NoObjectGeneratedError,
  Output,
  type Instructions,
  type LanguageModel,
  type ModelMessage,
} from "ai";
import { z } from "zod";
import { getModelCapabilities } from "./capabilities";
import { AiFoundationError } from "./errors";
import { extractTokenUsageBreakdown, type TokenUsageBreakdown } from "./pricing";
import { runQueuedWithBackoff, type RetryPolicyOptions } from "./rate-limit";

export interface StructuredRunParams<TSchema extends z.ZodType> {
  model: LanguageModel;
  modelId: string;
  schema: TSchema;
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  forceJsonMode?: boolean;
  temperature?: number;
  retryPolicy?: RetryPolicyOptions;
}

export interface StructuredRunResult<T> {
  object: T;
  mode: "structured_output" | "json_mode";
  usage: TokenUsageBreakdown;
}

/**
 * Places stable system instructions first with Anthropic ephemeral cache control
 * so prompt caching applies ahead of dynamic conversation messages or documents.
 */
export function buildModelPromptMessages(opts: {
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
}): { instructions?: Instructions; messages: ModelMessage[] } {
  const instructions: Instructions | undefined =
    opts.system && opts.system.trim().length > 0
      ? {
          role: "system",
          content: opts.system,
          providerOptions: {
            anthropic: { cacheControl: { type: "ephemeral" } },
          },
        }
      : undefined;

  const messages: ModelMessage[] =
    opts.messages && opts.messages.length > 0
      ? opts.messages.filter((m) => m.role !== "system")
      : [{ role: "user", content: opts.prompt ?? "" }];

  return instructions ? { instructions, messages } : { messages };
}

function extractJsonValue(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return JSON.parse(fenced ? fenced[1].trim() : trimmed);
}

async function runJsonModeWithZod<TSchema extends z.ZodType>(
  params: StructuredRunParams<TSchema>,
): Promise<Omit<StructuredRunResult<z.infer<TSchema>>, "mode">> {
  const jsonSystem = [
    params.system ?? "",
    "Respond strictly with valid JSON matching the requested schema. Do not include commentary.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const caps = getModelCapabilities(params.modelId);
  const result = await generateText({
    model: params.model,
    ...buildModelPromptMessages({
      system: jsonSystem,
      prompt: params.prompt,
      messages: params.messages,
    }),
    ...(caps.supportsTemperature ? { temperature: params.temperature ?? 0 } : {}),
    maxRetries: 0,
  });

  try {
    const parsed = extractJsonValue(result.text);
    const validated = params.schema.safeParse(parsed);
    if (!validated.success) {
      throw new AiFoundationError("invalidModelOutput", "Structured JSON failed Zod validation");
    }
    return {
      object: validated.data,
      usage: extractTokenUsageBreakdown(result.totalUsage),
    };
  } catch (err) {
    if (err instanceof AiFoundationError) throw err;
    throw new AiFoundationError("invalidModelOutput", "Failed parsing JSON model output", err);
  }
}

/**
 * Generates structured output using native json_schema when supported,
 * falling back to JSON + Zod validation if rejected or forced.
 */
export async function executeStructuredCall<TSchema extends z.ZodType>(
  params: StructuredRunParams<TSchema>,
): Promise<StructuredRunResult<z.infer<TSchema>>> {
  const caps = getModelCapabilities(params.modelId);
  const useStructured = caps.supportsStructuredOutput && !params.forceJsonMode;

  if (useStructured) {
    try {
      const res = await runQueuedWithBackoff(
        () =>
          generateText({
            model: params.model,
            ...buildModelPromptMessages(params),
            output: Output.object({ schema: params.schema }),
            ...(caps.supportsTemperature ? { temperature: params.temperature ?? 0 } : {}),
            maxRetries: 0,
          }),
        params.retryPolicy,
      );
      return {
        object: params.schema.parse(res.output),
        mode: "structured_output",
        usage: extractTokenUsageBreakdown(res.totalUsage),
      };
    } catch (err) {
      if (!NoObjectGeneratedError.isInstance(err)) throw err;
    }
  }

  const fallback = await runQueuedWithBackoff(
    () => runJsonModeWithZod(params),
    params.retryPolicy,
  );
  return { ...fallback, mode: "json_mode" };
}
