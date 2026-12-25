import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn() }));

import { filterHealthErrors, mapHealthErrorKey, sanitizeHealthErrorMessage } from "@/features/config/system-health-queries";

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

  it("Point 4: excludes completed time-budget pauses and maps known technical errors to i18n keys", () => {
    const filtered = filterHealthErrors([
      { id: "1", status: "completed", error: "Paused at time budget; next run resumes" },
      { id: "2", status: "not_configured", error: "Inbox not configured" },
      { id: "3", status: "failed", error: "Run timed out (stale > 15 min)" },
      { id: "4", status: "failed", error: "Connection reset" },
    ]);
    expect(filtered.map((r) => r.id)).toEqual(["2", "3", "4"]);
    expect(mapHealthErrorKey("Inbox not configured")).toBe("inboxNotConfigured");
    expect(mapHealthErrorKey("Run timed out (stale > 15 min)")).toBe("runTimedOut");
    expect(mapHealthErrorKey("Connection reset")).toBeNull();
  });
});
