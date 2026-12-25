import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn() }));

import { sanitizeHealthErrorMessage } from "@/features/config/system-health-queries";

describe("B7: system health error sanitization", () => {
  it("strips emails, bearer tokens, passport-like IDs and long numeric sequences", () => {
    const raw = "Sync failed for student@example.com with Bearer sk-ant-secret123 passport AB1234567 ref 9876543210";
    const clean = sanitizeHealthErrorMessage(raw);
    expect(clean).not.toContain("student@example.com");
    expect(clean).not.toContain("sk-ant-secret123");
    expect(clean).not.toContain("AB1234567");
    expect(clean).not.toContain("9876543210");
    expect(clean).toContain("[email]");
    expect(clean).toContain("Bearer [redacted]");
    expect(clean).toContain("[id]");
    expect(clean).toContain("[num]");
  });
});
