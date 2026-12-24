import { parsePageParam } from "@/lib/pagination";
import { STUDENT_MAIL_FILTERS, type StudentMailFilter } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMailFilter(raw: unknown): StudentMailFilter {
  return STUDENT_MAIL_FILTERS.find((f) => f === raw) ?? "all";
}

/** Reads `?mail=unread&page=2&email=<id>` of the student page, on the server. */
export function parseStudentMailParams(query: Record<string, string | string[] | undefined>) {
  const email = query.email;
  return {
    page: parsePageParam(query.page),
    filter: parseMailFilter(query.mail),
    focusEmailId: typeof email === "string" && UUID_RE.test(email) ? email : null,
  };
}

/** Link that opens one email of a student, or the Emails tab when no email is given. */
export function studentEmailHref(studentId: string, emailId?: string | null): string {
  return `/students/${studentId}?tab=emails${emailId ? `&email=${emailId}` : ""}`;
}
