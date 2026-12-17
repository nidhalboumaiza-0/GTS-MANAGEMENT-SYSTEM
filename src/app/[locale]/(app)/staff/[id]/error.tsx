"use client";

import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function StaffDetailError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const t = useTranslations("staff.errorBoundary");

  return (
    <EmptyState
      icon={<AlertCircle className="size-6" aria-hidden="true" />}
      title={t("title")}
      description={t("description")}
      action={
        <Button type="button" onClick={reset}>
          {t("retry")}
        </Button>
      }
    />
  );
}
