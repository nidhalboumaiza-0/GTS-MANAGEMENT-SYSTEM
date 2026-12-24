"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { markStudentEmailsReadAction, setEmailsReadAction } from "../read-actions";
import {
  applyReadOverrides,
  getReadOverrides,
  getServerReadOverrides,
  getServerUnreadSnapshots,
  getUnreadSnapshots,
  isReadPending,
  resolveIsRead,
  resolveUnreadCount,
  restoreReadOverrides,
  subscribeReadOverrides,
  type UnreadSnapshot,
} from "../read-store";
import type { EmailListItem } from "../types";

function useReadOverrides() {
  return React.useSyncExternalStore(subscribeReadOverrides, getReadOverrides, getServerReadOverrides);
}

/** Live unread counter of one student, shared by the tab badge and the list header. */
export function useUnreadCount(studentId: string, fromPage: UnreadSnapshot): number {
  const overrides = useReadOverrides();
  const snapshots = React.useSyncExternalStore(subscribeReadOverrides, getUnreadSnapshots, getServerUnreadSnapshots);
  const reloaded = snapshots.get(studentId);
  const newest = reloaded && reloaded.loadedAt > fromPage.loadedAt ? reloaded : fromPage;
  return resolveUnreadCount(overrides, studentId, newest);
}

export function useIsReadLookup(loadedAt: string) {
  const overrides = useReadOverrides();
  return React.useCallback((email: EmailListItem) => resolveIsRead(overrides, email, loadedAt), [overrides, loadedAt]);
}

/** Shows the change at once, saves it in the background and puts it back if saving fails. */
export function useReadMarkers(studentId: string) {
  const t = useTranslations("emails");
  const locale = useLocale();
  const { toast } = useToast();

  const save = React.useCallback(
    async (emails: Array<{ id: string; wasRead: boolean }>, read: boolean): Promise<boolean> => {
      const targets = emails.filter((e) => !isReadPending(e.id));
      if (targets.length === 0) return false;
      const previous = new Map(targets.map((e) => [e.id, getReadOverrides().get(e.id)]));
      applyReadOverrides(targets, { studentId, read, savedAt: null });
      const res = await setEmailsReadAction({ emailIds: targets.map((e) => e.id), read, locale }).catch(() => null);
      if (!res?.savedAt) {
        restoreReadOverrides(previous);
        toast({ title: t("read.saveFailed"), description: t("read.saveFailedHint"), tone: "danger" });
        return false;
      }
      applyReadOverrides(targets, { studentId, read, savedAt: res.savedAt });
      return true;
    },
    [locale, studentId, t, toast],
  );

  const setRead = React.useCallback(
    (email: EmailListItem, read: boolean) => save([{ id: email.id, wasRead: email.isRead }], read),
    [save],
  );

  const markAllRead = React.useCallback(async (loaded: EmailListItem[]) => {
    const res = await markStudentEmailsReadAction({ studentId, locale }).catch(() => null);
    if (!res?.savedAt || !res.emailIds) {
      toast({ title: t("read.saveFailed"), description: t("read.saveFailedHint"), tone: "danger" });
      return;
    }
    const loadedState = new Map(loaded.map((e) => [e.id, e.isRead]));
    const marked = res.emailIds.map((id) => ({ id, wasRead: loadedState.get(id) ?? false }));
    applyReadOverrides(marked, { studentId, read: true, savedAt: res.savedAt });
    toast({
      title: t("read.allMarked", { count: marked.length }),
      tone: "success",
      durationMs: 8000,
      action: marked.length > 0 ? { label: t("read.undo"), onClick: () => void save(marked, false) } : undefined,
    });
  }, [locale, save, studentId, t, toast]);

  return { setRead, markAllRead };
}
