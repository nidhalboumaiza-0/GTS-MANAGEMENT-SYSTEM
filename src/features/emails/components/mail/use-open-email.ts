"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { updateBrowserQuery } from "@/lib/browser-query";
import type { EmailListItem } from "../../types";

/** Same width as the `xl` breakpoint, where the list and the email are side by side. */
const SIDE_BY_SIDE = "(min-width: 80rem)";
const MARK_READ_AFTER_MS = 2000;

function isSideBySide(): boolean {
  return window.matchMedia(SIDE_BY_SIDE).matches;
}

/**
 * The open email lives in the URL (`?email=<id>`), so a link, a reload and Back all work. Without it,
 * wide screens preview the first email and narrow screens show the list.
 */
export function useOpenEmail(items: EmailListItem[], focused: EmailListItem | null) {
  const wantedId = useSearchParams().get("email");
  const opened = wantedId ? ([...items, ...(focused ? [focused] : [])].find((e) => e.id === wantedId) ?? null) : null;
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const pushedEntry = React.useRef(false);
  const previousId = React.useRef<string | null>(null);
  const openedId = opened?.id ?? null;

  // On narrow screens the list and the email replace each other, so focus has to follow.
  React.useEffect(() => {
    const before = previousId.current;
    previousId.current = openedId;
    if (before === openedId || isSideBySide()) return;
    if (openedId && pushedEntry.current) headingRef.current?.focus();
    if (!openedId && before) document.querySelector<HTMLElement>(`[data-email-row="${before}"]`)?.focus();
  }, [openedId]);

  const open = React.useCallback((email: EmailListItem) => {
    const sideBySide = isSideBySide();
    pushedEntry.current = !sideBySide;
    updateBrowserQuery({ email: email.id }, sideBySide ? "replace" : "push");
  }, []);

  const close = React.useCallback(() => {
    if (pushedEntry.current) window.history.back();
    else updateBrowserQuery({ email: null });
    pushedEntry.current = false;
  }, []);

  return { opened, shown: opened ?? items[0] ?? null, open, close, headingRef };
}

/** An email that someone opened and kept on screen counts as read, once. */
export function useMarkReadWhenOpened(
  opened: EmailListItem | null,
  isRead: boolean,
  markRead: (email: EmailListItem) => void,
) {
  const handled = React.useRef(new Set<string>());

  React.useEffect(() => {
    if (!opened || isRead || handled.current.has(opened.id)) return;
    const timer = window.setTimeout(() => {
      handled.current.add(opened.id);
      markRead(opened);
    }, MARK_READ_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [opened, isRead, markRead]);

  /** After a click on the read button the person decides, not the timer. */
  return React.useCallback((emailId: string) => void handled.current.add(emailId), []);
}
