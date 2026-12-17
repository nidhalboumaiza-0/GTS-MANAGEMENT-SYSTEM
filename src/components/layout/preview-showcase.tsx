"use client";

import { useTranslations } from "next-intl";
import {
  PreviewBadgesCard,
  PreviewButtonsCard,
} from "./preview/preview-buttons-badges";
import { PreviewInputsCard } from "./preview/preview-inputs";
import {
  PreviewOverlaysCard,
  PreviewStatesAndDropzone,
} from "./preview/preview-overlays-states";
import {
  PreviewChartSection,
  PreviewTableSection,
  PreviewTabsCard,
} from "./preview/preview-tabs-table";

export function PreviewShowcase() {
  const t = useTranslations("preview");

  return (
    <div className="space-y-8">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("heading")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("subheading")}</p>
      </div>
      <PreviewButtonsCard />
      <PreviewInputsCard />
      <PreviewBadgesCard />
      <PreviewTabsCard />
      <PreviewTableSection />
      <PreviewOverlaysCard />
      <PreviewStatesAndDropzone />
      <PreviewChartSection />
    </div>
  );
}
