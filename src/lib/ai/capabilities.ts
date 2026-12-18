import "server-only";

export interface ModelCapabilitiesInfo {
  modelId: string;
  supportsToolCalling: boolean;
  supportsStructuredOutput: boolean;
  supportsJsonMode: boolean;
  isTranscription: boolean;
}

const KNOWN_MODEL_CAPABILITIES: Record<string, Omit<ModelCapabilitiesInfo, "modelId">> = {
  "openai/gpt-oss-120b": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "openai/gpt-oss-20b": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "qwen/qwen3.8-27b": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "qwen/qwen3.6-27b": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "qwen/qwen3-32b": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "moonshotai/kimi-k2-instruct-0905": {
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "meta-llama/llama-4-maverick-17b-128e-instruct": {
    supportsToolCalling: true,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "meta-llama/llama-4-scout-17b-16e-instruct": {
    supportsToolCalling: true,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "llama-3.1-8b-instant": {
    supportsToolCalling: true,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "llama-3.3-70b-versatile": {
    supportsToolCalling: true,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    isTranscription: false,
  },
  "whisper-large-v3-turbo": {
    supportsToolCalling: false,
    supportsStructuredOutput: false,
    supportsJsonMode: false,
    isTranscription: true,
  },
  "whisper-large-v3": {
    supportsToolCalling: false,
    supportsStructuredOutput: false,
    supportsJsonMode: false,
    isTranscription: true,
  },
};

export function getModelCapabilities(modelId: string): ModelCapabilitiesInfo {
  const known = KNOWN_MODEL_CAPABILITIES[modelId];
  if (known) return { modelId, ...known };
  if (modelId.toLowerCase().includes("whisper")) {
    return {
      modelId,
      supportsToolCalling: false,
      supportsStructuredOutput: false,
      supportsJsonMode: false,
      isTranscription: true,
    };
  }
  return {
    modelId,
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    isTranscription: false,
  };
}
