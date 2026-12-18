"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";

const RETURN_URL_KEY = "gts_students_return_url";
const SCROLL_FOR_KEY = "gts_students_scroll_for";
const SCROLL_Y_KEY = "gts_students_scroll_y";

export function useRememberStudentsListUrl() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const qs = searchParams.toString();
  const currentUrl = qs ? `${pathname}?${qs}` : pathname;

  React.useEffect(() => {
    try {
      sessionStorage.setItem(RETURN_URL_KEY, currentUrl);
      const scrollFor = sessionStorage.getItem(SCROLL_FOR_KEY);
      if (scrollFor === currentUrl) {
        const y = Number.parseInt(sessionStorage.getItem(SCROLL_Y_KEY) ?? "0", 10);
        sessionStorage.removeItem(SCROLL_FOR_KEY);
        sessionStorage.removeItem(SCROLL_Y_KEY);
        if (Number.isFinite(y) && y > 0) {
          window.requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {
      // Ignore storage access failures in restricted environments
    }
  }, [currentUrl]);

  return React.useCallback(() => {
    try {
      sessionStorage.setItem(RETURN_URL_KEY, currentUrl);
      sessionStorage.setItem(SCROLL_FOR_KEY, currentUrl);
      sessionStorage.setItem(SCROLL_Y_KEY, String(window.scrollY));
    } catch {
      // Ignore storage access failures
    }
  }, [currentUrl]);
}

export function navigateBackToStudentsList(router: ReturnType<typeof useRouter>) {
  try {
    const saved = sessionStorage.getItem(RETURN_URL_KEY);
    if (saved && saved.startsWith("/students")) {
      router.push(saved);
      return;
    }
  } catch {
    // Fallback to default list
  }
  router.push("/students");
}
