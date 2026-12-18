export type AiErrorCode =
  | "notConfigured"
  | "rateLimited"
  | "dailyLimitReached"
  | "sensitiveDataBlocked"
  | "invalidModelOutput"
  | "unavailable";

export class AiFoundationError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message: string, cause?: unknown) {
    super(message, cause ? { cause } : undefined);
    this.name = "AiFoundationError";
    this.code = code;
  }
}

export class AiNotConfiguredError extends AiFoundationError {
  constructor(message = "AI provider is not configured") {
    super("notConfigured", message);
    this.name = "AiNotConfiguredError";
  }
}

export class AiSensitiveDataError extends AiFoundationError {
  readonly reason: string;

  constructor(reason: string) {
    super("sensitiveDataBlocked", `Blocked sensitive payload from AI: ${reason}`);
    this.name = "AiSensitiveDataError";
    this.reason = reason;
  }
}

export class AiRateLimitedError extends AiFoundationError {
  readonly retryAfterMs?: number;

  constructor(retryAfterMs?: number, cause?: unknown) {
    super("rateLimited", "AI provider rate limit exceeded", cause);
    this.name = "AiRateLimitedError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class AiDailyLimitError extends AiFoundationError {
  readonly used: number;
  readonly limit: number;

  constructor(used: number, limit: number) {
    super("dailyLimitReached", `Daily AI limit reached (${used}/${limit})`);
    this.name = "AiDailyLimitError";
    this.used = used;
    this.limit = limit;
  }
}
