import "server-only";

export interface ModelCapabilitiesInfo {
  modelId: string;
  supportsToolCalling: boolean;
  supportsStructuredOutput: boolean;
  supportsJsonMode: boolean;
  supportsPdfAndImage: boolean;
  supportsPromptCaching: boolean;
  supportsTemperature: boolean;
  isTranscription: boolean;
}

const KNOWN_MODEL_CAPABILITIES: Record<string, Omit<ModelCapabilitiesInfo, "modelId">> = {
  "claude-haiku-5-5": {
    supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: false, isTranscription: false,
  },
  "claude-sonnet-5-5": {
    supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: false, isTranscription: false,
  },
  "claude-opus-5-5": {
    supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: false, isTranscription: false,
  },
  "claude-haiku-4-5": {
    supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: false, isTranscription: false,
  },
  "claude-sonnet-4-5": {
    supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: false, isTranscription: false,
  },
  "whisper-large-v3-turbo": {
    supportsToolCalling: false, supportsStructuredOutput: false, supportsJsonMode: false,
    supportsPdfAndImage: false, supportsPromptCaching: false, supportsTemperature: false, isTranscription: true,
  },
  "whisper-large-v3": {
    supportsToolCalling: false, supportsStructuredOutput: false, supportsJsonMode: false,
    supportsPdfAndImage: false, supportsPromptCaching: false, supportsTemperature: false, isTranscription: true,
  },
};

export function getModelCapabilities(modelId: string): ModelCapabilitiesInfo {
  const normalized = modelId.trim().toLowerCase().replace(/^fake\//, "");
  if (normalized.includes("whisper")) {
    return { modelId, ...KNOWN_MODEL_CAPABILITIES["whisper-large-v3-turbo"] };
  }
  for (const [key, caps] of Object.entries(KNOWN_MODEL_CAPABILITIES)) {
    if (normalized === key || normalized.startsWith(`${key}-`)) return { modelId, ...caps };
  }
  if (normalized.includes("json-only")) {
    return {
      modelId, supportsToolCalling: true, supportsStructuredOutput: false, supportsJsonMode: true,
      supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: true, isTranscription: false,
    };
  }
  const isClaude = normalized.includes("claude");
  return {
    modelId, supportsToolCalling: true, supportsStructuredOutput: true, supportsJsonMode: true,
    supportsPdfAndImage: true, supportsPromptCaching: true, supportsTemperature: !isClaude, isTranscription: false,
  };
}
