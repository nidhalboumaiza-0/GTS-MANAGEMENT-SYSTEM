import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  clearLoginRateLimit,
  isLoginRateLimited,
  recordFailedLoginAttempt,
  resetAllLoginRateLimitsForTest,
} from "@/features/auth/rate-limit";

describe("Module 12: login rate limiter", () => {
  beforeEach(() => {
    resetAllLoginRateLimitsForTest();
  });

  it("blocks after 10 failed attempts for the same email and IP within the window", () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 9; i += 1) {
      recordFailedLoginAttempt("1.2.3.4", "User@Example.com", t0 + i * 100);
      expect(isLoginRateLimited("1.2.3.4", "user@example.com", t0 + i * 100)).toBe(false);
    }

    recordFailedLoginAttempt("1.2.3.4", "user@example.com", t0 + 1000);
    expect(isLoginRateLimited("1.2.3.4", "user@example.com", t0 + 1100)).toBe(true);

    // Clear resets email+IP lockout
    clearLoginRateLimit("1.2.3.4", "user@example.com");
    expect(isLoginRateLimited("1.2.3.4", "user@example.com", t0 + 1200)).toBe(false);
  });

  it("expires attempts after the 10-minute window", () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 10; i += 1) {
      recordFailedLoginAttempt("5.6.7.8", "emp@example.com", t0);
    }
    expect(isLoginRateLimited("5.6.7.8", "emp@example.com", t0 + 60_000)).toBe(true);
    expect(isLoginRateLimited("5.6.7.8", "emp@example.com", t0 + 11 * 60_000)).toBe(false);
  });
});
