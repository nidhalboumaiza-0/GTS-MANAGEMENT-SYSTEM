export type PasswordChangeErrorKey =
  | "passwordMismatch"
  | "passwordTooShort"
  | "passwordTooWeak"
  | "passwordSameAsOld"
  | "sessionExpired"
  | "passwordUpdateFailed";

const SESSION_ERROR_CODES = new Set([
  "session_expired",
  "session_not_found",
  "invalid_jwt",
  "bad_jwt",
  "user_not_found",
  "refresh_token_not_found",
]);

export function classifyPasswordUpdateError(error: {
  code?: string;
  status?: number;
  message?: string;
}): Exclude<PasswordChangeErrorKey, "passwordMismatch" | "passwordTooShort"> {
  const code = error.code?.toLowerCase() ?? "";
  const msg = error.message?.toLowerCase() ?? "";

  if (
    code === "same_password" ||
    msg.includes("different from the old password")
  ) {
    return "passwordSameAsOld";
  }

  if (
    code === "weak_password" ||
    msg.includes("weak") ||
    msg.includes("at least") ||
    msg.includes("password should be")
  ) {
    return "passwordTooWeak";
  }

  if (
    error.status === 401 ||
    error.status === 403 ||
    SESSION_ERROR_CODES.has(code) ||
    msg.includes("session") ||
    msg.includes("jwt")
  ) {
    return "sessionExpired";
  }

  return "passwordUpdateFailed";
}
