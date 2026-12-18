"use client";

import * as React from "react";
import { CheckCheck, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import type { StudentEmailsBundle } from "../types";
import { StudentEmailRowCard } from "./student-email-row-card";

export function StudentEmailsTab({
  studentId,
  bundle,
  canEdit = true,
}: {
  studentId: string;
  bundle: StudentEmailsBundle;
  canEdit?: boolean;
}) {
  const t = useTranslations("emails");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-foreground">{t("studentTab.title")}</h3>
          <Badge tone="neutral">{t("studentTab.count", { count: bundle.total })}</Badge>
          {bundle.unreadCount > 0 ? (
            <Badge tone="info">{t("studentTab.unreadCount", { count: bundle.unreadCount })}</Badge>
          ) : (
            <Badge tone="success"><CheckCheck className="size-3" aria-hidden="true" /><span>{t("studentTab.allRead")}</span></Badge>
          )}
        </div>
      </div>

      {bundle.items.length === 0 ? (
        <EmptyState
          icon={<Mail className="size-5" aria-hidden="true" />}
          title={t("studentTab.emptyTitle")}
          description={t("studentTab.emptyDescription")}
        />
      ) : (
        <>
          <div className="space-y-3">
            {bundle.items.map((email) => (
              <StudentEmailRowCard key={email.id} email={email} canEdit={canEdit} />
            ))}
          </div>
          <Pagination
            page={bundle.page}
            totalPages={Math.max(1, Math.ceil(bundle.total / bundle.pageSize))}
            totalItems={bundle.total}
            pageSize={bundle.pageSize}
            getHref={(p) => `/students/${studentId}?tab=emails&page=${p}`}
          />
        </>
      )}
    </div>
  );
}
