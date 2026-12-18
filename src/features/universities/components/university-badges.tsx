"use client";

import * as React from "react";
import { Building2, CheckSquare, ExternalLink, GraduationCap, Landmark, MapPin, MinusCircle, Square, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { toggleFavouriteAction } from "../actions";
import type { UniversityKind, UniversityListItem } from "../types";

export function UniversityKindBadge({ kind }: { kind: UniversityKind }) {
  const t = useTranslations("universities.kinds");
  const Icon = kind === "platform" ? Landmark : kind === "school" ? GraduationCap : Building2;
  const tone = kind === "platform" ? "info" : "neutral";
  return (
    <Badge tone={tone}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{t(kind)}</span>
    </Badge>
  );
}

export function FavouriteButton({
  universityId,
  initialFavourite,
  universityName,
  size = "sm",
}: {
  universityId: string;
  initialFavourite: boolean;
  universityName: string;
  size?: "sm" | "icon";
}) {
  const t = useTranslations("universities.actions");
  const tErr = useTranslations("universities.errors");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [fav, setFav] = React.useState(initialFavourite);
  const [pending, setPending] = React.useState(false);

  async function handleToggle() {
    const next = !fav;
    setFav(next);
    setPending(true);
    const res = await toggleFavouriteAction({ universityId, favourite: next, locale });
    setPending(false);
    if (!res.ok) {
      setFav(!next);
      toast({ title: tErr(res.errorKey ?? "actionFailed"), tone: "danger" });
      return;
    }
    toast({ title: t(next ? "addedFavourite" : "removedFavourite"), tone: "success" });
    router.refresh();
  }

  const label = fav
    ? t("removeFavouriteLabel", { name: universityName })
    : t("addFavouriteLabel", { name: universityName });

  return (
    <Button
      type="button"
      variant={fav ? "default" : "outline"}
      size={size}
      disabled={pending}
      aria-pressed={fav}
      aria-label={label}
      onClick={() => void handleToggle()}
    >
      <Star className={fav ? "size-4 fill-current" : "size-4"} aria-hidden="true" />
      {size === "sm" ? <span>{t(fav ? "favourited" : "favourite")}</span> : null}
    </Button>
  );
}

function UniversityCardMeta({ item, showCountry }: { item: UniversityListItem; showCountry: boolean }) {
  const t = useTranslations("universities");
  const location = [item.city, item.region].filter(Boolean).join(", ");
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {showCountry ? <CountryLabel code={item.countryCode} name={item.countryName} size="sm" /> : null}
        {location ? (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span>{location}</span>
          </span>
        ) : null}
      </div>
      {item.teachingLanguages.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {item.teachingLanguages.map((lang) => <Badge key={lang} tone="info">{t(`languages.${lang}`)}</Badge>)}
        </div>
      ) : null}
      {item.fields.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {item.fields.slice(0, 5).map((f) => (
            <Link key={f.id} href={`/universities/fields/${f.code}`}><Badge tone="neutral">{f.name}</Badge></Link>
          ))}
          {item.fields.length > 5 ? <Badge tone="neutral">+{item.fields.length - 5}</Badge> : null}
        </div>
      ) : null}
    </>
  );
}

function UniversityCardFooter({
  item, compareSelected, onToggleCompare,
}: {
  item: UniversityListItem; compareSelected?: boolean; onToggleCompare?: (id: string) => void;
}) {
  const t = useTranslations("universities");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      {onToggleCompare ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => onToggleCompare(item.id)}>
          {compareSelected ? <CheckSquare className="size-4 text-primary" aria-hidden="true" /> : <Square className="size-4" aria-hidden="true" />}
          <span>{t("actions.compare")}</span>
        </Button>
      ) : <span />}
      <div className="flex items-center gap-2">
        {item.websiteUrl ? (
          <Button asChild variant="ghost" size="sm">
            <a href={item.websiteUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /><span>{t("actions.website")}</span>
            </a>
          </Button>
        ) : null}
        <Button asChild variant="outline" size="sm">
          <Link href={`/universities/${item.id}`}>{t("actions.open")}</Link>
        </Button>
      </div>
    </div>
  );
}

export function UniversityCardItem({
  item, compareSelected, onToggleCompare, showCountry = false,
}: {
  item: UniversityListItem; compareSelected?: boolean; onToggleCompare?: (id: string) => void; showCountry?: boolean;
}) {
  const t = useTranslations("universities");
  return (
    <Card className={!item.isActive ? "opacity-75" : undefined}>
      <CardContent className="flex h-full flex-col justify-between gap-3 pt-5">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <UniversityKindBadge kind={item.kind} />
                {!item.isActive ? <Badge tone="warning"><MinusCircle className="size-3.5" aria-hidden="true" /><span>{t("statuses.inactive")}</span></Badge> : null}
                {item.offersDoctorate ? <Badge tone="success"><GraduationCap className="size-3.5" aria-hidden="true" /><span>{t("badges.doctorate")}</span></Badge> : null}
              </div>
              <Link href={`/universities/${item.id}`} className="block text-base font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">
                {item.name}
              </Link>
            </div>
            <FavouriteButton universityId={item.id} initialFavourite={item.isFavourite} universityName={item.name} size="icon" />
          </div>
          <UniversityCardMeta item={item} showCountry={showCountry} />
        </div>
        <UniversityCardFooter item={item} compareSelected={compareSelected} onToggleCompare={onToggleCompare} />
      </CardContent>
    </Card>
  );
}
