"use client";

import { Building2, CheckCircle2, GraduationCap, HelpCircle, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryFlag } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import type { SuggestedUniversityItem } from "../types";

function SuggestionRow({ item, canEdit, onApply }: { item: SuggestedUniversityItem; canEdit: boolean; onApply: (universityId: string) => void }) {
  const t = useTranslations("applications.suggested");
  const isCentre = item.kind === "training_center";
  const href = isCentre ? `/training-centres/${item.id}` : `/universities/${item.id}`;
  const ApplyIcon = isCentre ? Building2 : GraduationCap;
  return (
    <li className="flex items-center justify-between gap-3 px-5 py-3">
      <div className="min-w-0 space-y-0.5">
        <Link dir="auto" href={href} className="line-clamp-2 text-sm font-medium text-foreground hover:text-primary hover:underline">{item.name}</Link>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <CountryFlag code={item.countryCode} size="sm" />
          <span>{item.city ?? item.countryName}</span>
          {item.agencyApplicationCount > 0 ? <span>{t("usedByAgency", { count: item.agencyApplicationCount })}</span> : null}
          {isCentre && item.studentVisa === "yes" ? (
            <Badge tone="success"><CheckCircle2 className="size-3" aria-hidden="true" /><span>{t("visaPossible")}</span></Badge>
          ) : null}
          {isCentre && item.studentVisa === "unclear" ? (
            <Badge tone="warning"><HelpCircle className="size-3" aria-hidden="true" /><span>{t("visaUnclear")}</span></Badge>
          ) : null}
        </p>
      </div>
      {canEdit ? (
        <Button type="button" size="sm" variant="outline" onClick={() => onApply(item.id)}>
          <ApplyIcon className="size-3.5" aria-hidden="true" /><span>{t("applyButton")}</span>
        </Button>
      ) : null}
    </li>
  );
}

export function SuggestedUniversities({
  suggestions,
  canEdit,
  onApply,
  titleKey = "title",
}: {
  suggestions: SuggestedUniversityItem[];
  canEdit: boolean;
  onApply: (universityId: string) => void;
  titleKey?: "title" | "trainingCentresTitle";
}) {
  const t = useTranslations("applications.suggested");
  if (suggestions.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center gap-2 border-b border-border py-4">
        <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
        <CardTitle>{t(titleKey)}</CardTitle>
      </CardHeader>
      <ul className="divide-y divide-border">
        {suggestions.map((u) => <SuggestionRow key={u.id} item={u} canEdit={canEdit} onApply={onApply} />)}
      </ul>
    </Card>
  );
}
