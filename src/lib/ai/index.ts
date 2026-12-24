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
  estimateAiCostUsd,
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
  checkMonthlyAiBudget,
  computeBudgetThresholds,
  DEFAULT_AI_DAILY_LIMIT,
  DEFAULT_AI_MONTHLY_BUDGET_USD,
  getAiDailyLimit,
  getAiMonthlyBudgetStatus,
  getTodayAiUsageCount,
  getTunisDayStartIso,
  getTunisMonthStartIso,
  parseDailyLimitValue,
  parseMonthlyBudgetValue,
  recordAiUsage,
  type AiMonthlyBudgetStatus,
} from "./usage";
