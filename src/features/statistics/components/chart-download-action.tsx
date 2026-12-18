"use client";

import * as React from "react";
import { ImageDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { downloadFigureAsPng } from "@/lib/charts/export-chart";

export function ChartPngButton({
  figureRef,
  filename,
}: {
  figureRef: React.RefObject<HTMLElement | null>;
  filename: string;
}) {
  const t = useTranslations("statistics.actions");
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t("downloadPng")}
      title={t("downloadPng")}
      onClick={() => downloadFigureAsPng(figureRef.current, filename)}
    >
      <ImageDown className="size-4" aria-hidden="true" />
    </Button>
  );
}
