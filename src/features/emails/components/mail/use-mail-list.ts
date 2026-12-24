"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { updateBrowserQuery } from "@/lib/browser-query";
import { parsePageParam } from "@/lib/pagination";
import { parseMailFilter } from "../../mail-params";
import { loadStudentEmailsAction } from "../../read-actions";
import { publishUnreadSnapshot } from "../../read-store";
import type { StudentEmailsBundle, StudentMailFilter } from "../../types";

function writeListQuery(filter: StudentMailFilter, page: number) {
  updateBrowserQuery({
    mail: filter === "all" ? null : filter,
    page: page > 1 ? String(page) : null,
    email: null,
  });
}

/** Newest data for the wanted list, or the list still on screen while the wanted one loads. */
function pickBundle(candidates: StudentEmailsBundle[], filter: StudentMailFilter, page: number): StudentEmailsBundle {
  const byAge = [...candidates].sort((a, b) => b.loadedAt.localeCompare(a.loadedAt));
  return byAge.find((b) => b.filter === filter && b.page === page) ?? byAge[0];
}

/** Current page of emails; changing filter or page reloads the emails alone, not the student page. */
export function useMailList(studentId: string, fromPage: StudentEmailsBundle) {
  const t = useTranslations("emails");
  const locale = useLocale();
  const { toast } = useToast();
  const query = useSearchParams();
  const filter = parseMailFilter(query.get("mail"));
  const page = parsePageParam(query.get("page") ?? undefined);
  const [reloaded, setReloaded] = React.useState<StudentEmailsBundle | null>(null);
  const [busy, setBusy] = React.useState(false);
  const latestRequest = React.useRef(0);
  const bundle = pickBundle(reloaded ? [reloaded, fromPage] : [fromPage], filter, page);

  async function show(nextFilter: StudentMailFilter, nextPage: number) {
    const request = ++latestRequest.current;
    writeListQuery(nextFilter, nextPage);
    setBusy(true);
    const res = await loadStudentEmailsAction({ studentId, filter: nextFilter, page: nextPage, locale }).catch(() => null);
    if (request !== latestRequest.current) return;
    setBusy(false);
    if (!res?.bundle) {
      writeListQuery(bundle.filter, bundle.page);
      toast({ title: t("list.loadFailed"), description: t("read.saveFailedHint"), tone: "danger" });
      return;
    }
    publishUnreadSnapshot(studentId, res.bundle);
    setReloaded(res.bundle);
  }

  return { bundle, filter, busy, show };
}
