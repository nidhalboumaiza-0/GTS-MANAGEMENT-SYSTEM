"use client";

import { Inbox } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import type { EmailsToCheckBundle } from "../types";
import { EmailToCheckCard } from "./email-to-check-card";

export function EmailsToCheckView({ bundle }: { bundle: EmailsToCheckBundle }) {
  const t = useTranslations("emails");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{t("toCheck.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("toCheck.description")}</p>
        </div>
        <Badge tone={bundle.total > 0 ? "warning" : "neutral"}>
          {t("toCheck.count", { count: bundle.total })}
        </Badge>
      </div>

      {bundle.items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-5" aria-hidden="true" />}
          title={t("toCheck.emptyTitle")}
          description={t("toCheck.emptyDescription")}
        />
      ) : (
        <>
          <div className="space-y-3">
            {bundle.items.map((email) => (
              <EmailToCheckCard key={email.id} email={email} />
            ))}
          </div>
          <Pagination
            page={bundle.page}
            totalPages={Math.max(1, Math.ceil(bundle.total / bundle.pageSize))}
            totalItems={bundle.total}
            pageSize={bundle.pageSize}
            getHref={(p) => `/emails/to-check?page=${p}`}
          />
        </>
      )}
    </div>
  );
}
