"use client";

import { useTranslations } from "next-intl";
import type { EmailAiChangeItem } from "../../types";
import { useMailDates } from "./mail-dates";

const APPLICATION_STATUSES = new Set(["preparing", "submitted", "accepted", "refused", "withdrawn"]);

function readText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readContactEmail(value: unknown): string | null {
  return value && typeof value === "object" ? readText((value as { email?: unknown }).email) : null;
}

/** Turns a stored change (`applications.status`, …) into a sentence staff can read. */
export function useChangeSentence() {
  const t = useTranslations("emails.changes");
  const tStatus = useTranslations("statuses.application");
  const { aiText } = useMailDates();

  function applicationStatus(change: EmailAiChangeItem): string {
    const after = readText(change.afterValue);
    const before = readText(change.beforeValue);
    if (!after || !APPLICATION_STATUSES.has(after)) return t("other");
    if (!before || !APPLICATION_STATUSES.has(before)) return t("statusTo", { after: tStatus(after) });
    return t("statusFromTo", { before: tStatus(before), after: tStatus(after) });
  }

  return function describe(change: EmailAiChangeItem): string {
    const text = readText(change.afterValue);
    switch (`${change.entity}.${change.field}`) {
      case "applications.status":
        return applicationStatus(change);
      case "student_tasks.created":
        return text ? t("taskCreated", { title: aiText(text) }) : t("taskCreatedPlain");
      case "student_files.ai_status_note":
        return text ? t("visaNote", { note: aiText(text) }) : t("other");
      case "emails.student_id":
        return t("linkedToStudent");
      case "university_contacts.created": {
        const email = readContactEmail(change.afterValue);
        return email ? t("contactAdded", { email }) : t("contactAddedPlain");
      }
      default:
        return change.entity === "universities" ? t("universityUpdated") : t("other");
    }
  };
}
