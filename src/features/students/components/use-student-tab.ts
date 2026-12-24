"use client";

import { useSearchParams } from "next/navigation";
import { updateBrowserQuery } from "@/lib/browser-query";

export const STUDENT_TABS = ["overview", "visa", "scholarships", "applications", "emails", "history"] as const;
export type StudentTab = (typeof STUDENT_TABS)[number];

/** Open tab of the student page, kept in the URL so links to a tab work from inside the page too. */
export function useStudentTab(showHistory: boolean) {
  const wanted = useSearchParams().get("tab");
  const known = STUDENT_TABS.find((tab) => tab === wanted) ?? "overview";
  const tab: StudentTab = known === "history" && !showHistory ? "overview" : known;

  function openTab(next: string) {
    updateBrowserQuery({ tab: next === "overview" ? null : next, page: null, mail: null, email: null });
  }

  return { tab, openTab };
}
