import "server-only";

interface AttemptBucket {
  timestamps: number[];
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_EMAIL_IP_ATTEMPTS = 10;
const MAX_IP_ATTEMPTS = 25;
const MAX_BUCKETS = 2000;

const buckets = new Map<string, AttemptBucket>();

function pruneBucket(key: string, now: number): number[] {
  const existing = buckets.get(key);
  if (!existing) return [];
  const valid = existing.timestamps.filter((ts) => now - ts < WINDOW_MS);
  if (valid.length === 0) {
    buckets.delete(key);
  } else {
    existing.timestamps = valid;
  }
  return valid;
}

function makeEmailIpKey(ip: string, email: string): string {
  return `ei:${ip}:${email.trim().toLowerCase()}`;
}

function makeIpKey(ip: string): string {
  return `ip:${ip}`;
}

export function isLoginRateLimited(
  ip: string,
  email: string,
  now = Date.now(),
): boolean {
  const emailAttempts = pruneBucket(makeEmailIpKey(ip, email), now);
  if (emailAttempts.length >= MAX_EMAIL_IP_ATTEMPTS) return true;
  const ipAttempts = pruneBucket(makeIpKey(ip), now);
  return ipAttempts.length >= MAX_IP_ATTEMPTS;
}

export function recordFailedLoginAttempt(
  ip: string,
  email: string,
  now = Date.now(),
): void {
  if (buckets.size >= MAX_BUCKETS) {
    buckets.clear();
  }
  for (const key of [makeEmailIpKey(ip, email), makeIpKey(ip)]) {
    const valid = pruneBucket(key, now);
    valid.push(now);
    buckets.set(key, { timestamps: valid });
  }
}

export function clearLoginRateLimit(ip: string, email: string): void {
  buckets.delete(makeEmailIpKey(ip, email));
}

export function resetAllLoginRateLimitsForTest(): void {
  buckets.clear();
}
