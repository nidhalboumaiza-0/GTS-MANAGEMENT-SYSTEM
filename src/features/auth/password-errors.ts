export type PasswordChangeErrorKey =
  | "passwordMismatch"
  | "passwordTooShort"
  | "passwordTooWeak"
  | "passwordSameAsOld"
  | "sessionExpired"
  | "passwordUpdateFailed";

type ClassifiedAuthError = Exclude<
  PasswordChangeErrorKey,
  "passwordMismatch" | "passwordTooShort"
>;

const SESSION_ERROR_CODES = new Set([
  "session_expired",
  "session_not_found",
  "invalid_jwt",
  "bad_jwt",
  "user_not_found",
  "refresh_token_not_found",
]);

function isSamePasswordError(code: string, msg: string): boolean {
  return code === "same_password" || msg.includes("different from the old password");
}

function isWeakPasswordError(code: string, msg: string): boolean {
  return (
    code === "weak_password" ||
    msg.includes("weak") ||
    msg.includes("at least") ||
    msg.includes("password should be")
  );
}

function isSessionExpiredError(
  status: number | undefined,
  code: string,
  msg: string,
): boolean {
  if (status === 401 || status === 403 || SESSION_ERROR_CODES.has(code)) {
    return true;
  }
  return msg.includes("session") || msg.includes("jwt");
}

export function classifyPasswordUpdateError(error: {
  code?: string;
  status?: number;
  message?: string;
}): ClassifiedAuthError {
  const code = error.code?.toLowerCase() ?? "";
  const msg = error.message?.toLowerCase() ?? "";

  if (isSamePasswordError(code, msg)) return "passwordSameAsOld";
  if (isWeakPasswordError(code, msg)) return "passwordTooWeak";
  if (isSessionExpiredError(error.status, code, msg)) return "sessionExpired";
  return "passwordUpdateFailed";
}
