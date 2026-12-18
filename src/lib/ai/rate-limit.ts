import "server-only";
import { APICallError, RetryError } from "ai";
import { AiRateLimitedError } from "./errors";

export interface RetryPolicyOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  queue?: AiWorkQueue;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 800;
const DEFAULT_MAX_DELAY_MS = 15_000;

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readHeaderRetryAfterMs(headers?: Record<string, string>): number | undefined {
  if (!headers) return undefined;
  const msHeader = headers["retry-after-ms"];
  if (msHeader) {
    const parsed = Number.parseFloat(msHeader);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const secHeader = headers["retry-after"];
  if (secHeader) {
    const parsed = Number.parseFloat(secHeader);
    if (Number.isFinite(parsed) && parsed > 0) return parsed * 1000;
  }
  return undefined;
}

export function extractRateLimitInfo(err: unknown): {
  isRateLimited: boolean;
  retryAfterMs?: number;
} {
  if (APICallError.isInstance(err)) {
    if (err.statusCode === 429) {
      return { isRateLimited: true, retryAfterMs: readHeaderRetryAfterMs(err.responseHeaders) };
    }
    return { isRateLimited: false };
  }
  if (RetryError.isInstance(err)) {
    const last = err.lastError;
    if (last && last !== err) return extractRateLimitInfo(last);
  }
  if (typeof err === "object" && err !== null) {
    const rec = err as { statusCode?: unknown; status?: unknown; message?: unknown };
    if (rec.statusCode === 429 || rec.status === 429) return { isRateLimited: true };
    if (typeof rec.message === "string" && rec.message.includes("429")) {
      return { isRateLimited: true };
    }
  }
  return { isRateLimited: false };
}

export function calculateBackoffDelayMs(
  attempt: number,
  opts: { baseDelayMs: number; maxDelayMs: number; retryAfterMs?: number; random: () => number },
): number {
  const exponential = Math.min(opts.maxDelayMs, opts.baseDelayMs * Math.pow(2, attempt));
  const jitter = Math.round(exponential * 0.25 * opts.random());
  const withJitter = exponential + jitter;
  if (opts.retryAfterMs && opts.retryAfterMs > 0) {
    return Math.min(opts.maxDelayMs, Math.max(opts.retryAfterMs, withJitter));
  }
  return withJitter;
}

class AiWorkQueue {
  private tail: Promise<void> = Promise.resolve();
  private pending = 0;

  get queuedCount(): number {
    return this.pending;
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    this.pending += 1;
    const run = this.tail.then(task, task);
    this.tail = run.then(
      () => { this.pending = Math.max(0, this.pending - 1); },
      () => { this.pending = Math.max(0, this.pending - 1); },
    );
    return run;
  }
}

export function createAiWorkQueue(): AiWorkQueue {
  return new AiWorkQueue();
}

export const defaultAiWorkQueue = new AiWorkQueue();

export async function runQueuedWithBackoff<T>(
  task: () => Promise<T>,
  policy: RetryPolicyOptions = {},
): Promise<T> {
  const queue = policy.queue ?? defaultAiWorkQueue;
  const maxRetries = policy.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = policy.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = policy.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const random = policy.random ?? Math.random;
  const sleep = policy.sleep ?? defaultSleep;

  return queue.enqueue(async () => {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        return await task();
      } catch (err) {
        const info = extractRateLimitInfo(err);
        if (!info.isRateLimited) throw err;
        if (attempt >= maxRetries) throw new AiRateLimitedError(info.retryAfterMs, err);
        const delay = calculateBackoffDelayMs(attempt, {
          baseDelayMs,
          maxDelayMs,
          retryAfterMs: info.retryAfterMs,
          random,
        });
        await sleep(delay);
      }
    }
    throw new AiRateLimitedError();
  });
}
