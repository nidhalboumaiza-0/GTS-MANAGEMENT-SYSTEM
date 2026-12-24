"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function DeleteFileButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("visaScholarships.actions");
  return (
    <Button type="button" variant="ghost" size="sm" className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg" onClick={onClick}>
      <Trash2 className="size-3.5" aria-hidden="true" />
      <span>{t("deleteFile")}</span>
    </Button>
  );
}
