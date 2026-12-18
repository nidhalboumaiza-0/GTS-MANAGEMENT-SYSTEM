import "server-only";
import {
  generateText,
  NoObjectGeneratedError,
  Output,
  type LanguageModel,
  type ModelMessage,
} from "ai";
import { z } from "zod";
import { getModelCapabilities } from "./capabilities";
import { AiFoundationError } from "./errors";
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
  inputTokens: number;
  outputTokens: number;
}

export function buildModelPromptArgs(opts: {
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
}) {
  return opts.messages
    ? { system: opts.system, messages: opts.messages }
    : { system: opts.system, prompt: opts.prompt ?? "" };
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

  const result = await generateText({
    model: params.model,
    ...buildModelPromptArgs({
      system: jsonSystem,
      prompt: params.prompt,
      messages: params.messages,
    }),
    temperature: params.temperature ?? 0,
    maxRetries: 0,
    providerOptions: { groq: { structuredOutputs: false } },
  });

  try {
    const parsed = extractJsonValue(result.text);
    const validated = params.schema.safeParse(parsed);
    if (!validated.success) {
      throw new AiFoundationError("invalidModelOutput", "Structured JSON failed Zod validation");
    }
    return {
      object: validated.data,
      inputTokens: result.totalUsage.inputTokens ?? 0,
      outputTokens: result.totalUsage.outputTokens ?? 0,
    };
  } catch (err) {
    if (err instanceof AiFoundationError) throw err;
    throw new AiFoundationError("invalidModelOutput", "Failed parsing JSON model output", err);
  }
}

/**
 * Generates structured output using native json_schema when supported,
 * falling back to Groq JSON mode + Zod validation if unsupported or rejected.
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
            ...buildModelPromptArgs(params),
            output: Output.object({ schema: params.schema }),
            temperature: params.temperature ?? 0,
            maxRetries: 0,
          }),
        params.retryPolicy,
      );
      return {
        object: params.schema.parse(res.output),
        mode: "structured_output",
        inputTokens: res.totalUsage.inputTokens ?? 0,
        outputTokens: res.totalUsage.outputTokens ?? 0,
      };
    } catch (err) {
      if (!NoObjectGeneratedError.isInstance(err)) throw err;
    }
  }

  const jsonResult = await runQueuedWithBackoff(
    () => runJsonModeWithZod(params),
    params.retryPolicy,
  );
  return { ...jsonResult, mode: "json_mode" };
}
