import { describe, expect, it } from "vitest";
import { classifyPasswordUpdateError } from "@/features/auth/password-errors";

describe("classifyPasswordUpdateError", () => {
  it("maps same_password to passwordSameAsOld", () => {
    expect(
      classifyPasswordUpdateError({
        code: "same_password",
        status: 422,
        message: "New password should be different from the old password.",
      }),
    ).toBe("passwordSameAsOld");
  });

  it("maps weak_password to passwordTooWeak", () => {
    expect(
      classifyPasswordUpdateError({
        code: "weak_password",
        status: 422,
        message: "Password should be at least 6 characters.",
      }),
    ).toBe("passwordTooWeak");
  });

  it("maps expired or missing sessions to sessionExpired", () => {
    expect(
      classifyPasswordUpdateError({
        code: "session_not_found",
        status: 403,
        message: "Session from session_id claim in JWT does not exist",
      }),
    ).toBe("sessionExpired");

    expect(
      classifyPasswordUpdateError({
        status: 401,
        message: "invalid JWT",
      }),
    ).toBe("sessionExpired");
  });

  it("falls back to passwordUpdateFailed for unknown errors", () => {
    expect(
      classifyPasswordUpdateError({
        code: "unexpected_failure",
        status: 500,
        message: "Internal server error",
      }),
    ).toBe("passwordUpdateFailed");
  });
});
