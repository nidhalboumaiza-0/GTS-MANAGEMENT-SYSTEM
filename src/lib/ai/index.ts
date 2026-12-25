export {
  getModelCapabilities,
  type ModelCapabilitiesInfo,
} from "./capabilities";
export {
  generateAiStructured,
  generateAiText,
  transcribeAiAudio,
  type AiCommonOptions,
  type GenerateAiStructuredOptions,
  type GenerateAiTextOptions,
  type TranscribeAiAudioOptions,
} from "./client";
export {
  getAiModelId,
  getAiStatus,
  getAnthropicApiKey,
  getAnthropicBaseUrl,
  getGroqApiKey,
  isAiConfigured,
  isIdentityAiEnabled,
  isIdentityAiSwitchEnabled,
  isOfficialAnthropicBaseUrl,
  isSttConfigured,
  type AiModelRole,
  type AiStatusSummary,
} from "./env";
export {
  AiBudgetPausedError,
  AiDailyLimitError,
  AiFoundationError,
  AiNotConfiguredError,
  AiRateLimitedError,
  AiSensitiveDataError,
  type AiErrorCode,
} from "./errors";
export {
  createFakeLanguageModel,
  createFakeTranscriptionModel,
  type FakeLanguageModelOptions,
  type FakeLanguageStep,
} from "./fake-model";
export {
  audioMimeForFormat,
  detectAudioMagicBytes,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  MIN_BILLED_VOICE_SECONDS,
  sanitizeVoiceLanguage,
  type DetectedAudioFormat,
} from "./audio-validate";
export {
  estimateAiCostUsd,
  estimateSttCostUsd,
  extractTokenUsageBreakdown,
  MODEL_PRICE_TABLE,
  resolveModelPricing,
  type ModelPriceRates,
  type TokenUsageBreakdown,
} from "./pricing";
export {
  calculateBackoffDelayMs,
  createAiWorkQueue,
  extractRateLimitInfo,
  runQueuedWithBackoff,
  type RetryPolicyOptions,
} from "./rate-limit";
export {
  assertIdentityAiAllowed,
  assertSafeForAi,
  filterSafeDocumentsForAi,
  IDENTITY_AI_FEATURES,
  IDENTITY_DOCUMENT_CODES,
  SENSITIVE_DOCUMENT_CODES,
  type AiDocumentMetadata,
  type AiGuardPayload,
} from "./sensitive-guard";
export {
  buildModelPromptMessages,
  executeStructuredCall,
} from "./structured";
export {
  checkDailyAiQuota,
  checkDailyChatQuota,
  checkDailyVoiceQuota,
  checkMonthlyAiBudget,
  computeBudgetThresholds,
  DEFAULT_AI_CHAT_DAILY_LIMIT,
  DEFAULT_AI_CHAT_MAX_ANSWER_TOKENS,
  DEFAULT_AI_CHAT_MAX_DRAFT_TOKENS,
  DEFAULT_AI_CHAT_MEMORY_LIMIT_TOKENS,
  DEFAULT_AI_DAILY_LIMIT,
  DEFAULT_AI_MONTHLY_BUDGET_USD,
  DEFAULT_AI_VOICE_DAILY_LIMIT,
  getAiChatSettings,
  getAiDailyLimit,
  getAiMonthlyBudgetStatus,
  getTodayAiUsageCount,
  getTodayChatUsageCount,
  getTodayVoiceUsageCount,
  getTunisDayStartIso,
  getTunisMonthStartIso,
  getVoiceDailyLimit,
  MAX_AI_CHAT_MEMORY_LIMIT_TOKENS,
  parseDailyLimitValue,
  parseMonthlyBudgetValue,
  recordAiUsage,
  type AiChatSettings,
  type AiMonthlyBudgetStatus,
} from "./usage";
