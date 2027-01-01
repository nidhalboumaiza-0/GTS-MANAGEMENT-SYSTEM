"use client";

import { AlertCircle, Briefcase, CheckCircle2, CheckSquare, ExternalLink, HelpCircle, MapPin, MinusCircle, Square, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { FavouriteButton } from "@/features/universities";
import { Link } from "@/i18n/navigation";
import { getTriStatePresentation, safeExternalHref } from "../helpers";
import type { TrainingListItem, TrainingOwnership, TriState } from "../types";

export function TriStateBadge({ kind, value }: { kind: "visa" | "nonEu"; value: TriState }) {
  const t = useTranslations("trainingCentres.status");
  const meta = getTriStatePresentation(value);
  const Icon = value === "yes" ? CheckCircle2 : value === "no" ? XCircle : HelpCircle;
  return (
    <Badge tone={meta.tone}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t(`${kind}.${meta.labelKey}`)}</span>
    </Badge>
  );
}

export function OwnershipBadge({ ownership }: { ownership: TrainingOwnership | null }) {
  const t = useTranslations("trainingCentres.ownership");
  if (!ownership) return null;
  return <Badge tone="neutral">{t(ownership)}</Badge>;
}

function CardBadgesRow({ item }: { item: TrainingListItem }) {
  const t = useTranslations("trainingCentres");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <TriStateBadge kind="visa" value={item.studentVisa} />
      <TriStateBadge kind="nonEu" value={item.acceptsNonEu} />
      <OwnershipBadge ownership={item.ownership} />
      {item.hasApprenticeship ? (
        <Badge tone="info">
          <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("badges.apprenticeship")}</span>
        </Badge>
      ) : null}
      {!item.isActive ? (
        <Badge tone="warning">
          <MinusCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("badges.inactive")}</span>
        </Badge>
      ) : null}
    </div>
  );
}

function CardFooter({ item, compareSelected, onToggleCompare }: { item: TrainingListItem; compareSelected?: boolean; onToggleCompare?: (id: string) => void }) {
  const t = useTranslations("trainingCentres");
  const safeSite = safeExternalHref(item.websiteUrl);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      {onToggleCompare ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => onToggleCompare(item.id)}>
          {compareSelected ? <CheckSquare className="size-4 text-primary" aria-hidden="true" /> : <Square className="size-4" aria-hidden="true" />}
          <span>{t("actions.compare")}</span>
        </Button>
      ) : (
        <span className="text-xs tabular-nums text-muted-foreground">{t("list.programmesCount", { count: item.programmesCount })}</span>
      )}
      <div className="flex items-center gap-2">
        {safeSite ? (
          <Button asChild variant="ghost" size="sm">
            <a href={safeSite} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              <span>{t("actions.website")}</span>
            </a>
          </Button>
        ) : null}
        <Button asChild variant="outline" size="sm">
          <Link href={`/training-centres/${item.id}`}>{t("actions.open")}</Link>
        </Button>
      </div>
    </div>
  );
}

export function TrainingCentreCard({
  item,
  compareSelected,
  onToggleCompare,
  showCountry = false,
}: {
  item: TrainingListItem;
  compareSelected?: boolean;
  onToggleCompare?: (id: string) => void;
  showCountry?: boolean;
}) {
  const t = useTranslations("trainingCentres");
  const location = [item.city, item.region].filter(Boolean).join(", ");
  return (
    <Card className={!item.isActive ? "opacity-75" : undefined}>
      <CardContent className="flex h-full flex-col justify-between gap-3 pt-5">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              <CardBadgesRow item={item} />
              <Link dir="auto" href={`/training-centres/${item.id}`} className="block break-words text-base font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">
                {item.name}
              </Link>
              {item.studentVisa === "no" ? (
                <p className="flex items-center gap-1 text-xs font-medium text-danger-fg">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{t("warnings.visaNoShort")}</span>
                </p>
              ) : null}
            </div>
            <FavouriteButton universityId={item.id} initialFavourite={item.isFavourite} universityName={item.name} size="icon" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {showCountry ? <CountryLabel code={item.countryCode} name={item.countryName} size="sm" /> : null}
            {location ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span>{location}</span></span> : null}
            <span className="tabular-nums">• {t("list.programmesCount", { count: item.programmesCount })}</span>
          </div>
          {item.fields.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {item.fields.slice(0, 4).map((f) => <Badge key={f.id} tone="neutral">{f.name}</Badge>)}
              {item.fields.length > 4 ? <Badge tone="neutral">+{item.fields.length - 4}</Badge> : null}
            </div>
          ) : null}
        </div>
        <CardFooter item={item} compareSelected={compareSelected} onToggleCompare={onToggleCompare} />
      </CardContent>
    </Card>
  );
}
