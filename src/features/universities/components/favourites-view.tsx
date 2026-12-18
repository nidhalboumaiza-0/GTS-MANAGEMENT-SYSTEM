"use client";

import * as React from "react";
import { ArrowLeft, GitCompare, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { useClientPagination } from "@/components/ui/use-pagination";
import { Link } from "@/i18n/navigation";
import type { UniversityListItem } from "../types";
import { UniversityCardItem } from "./university-badges";

function FavouritesHeader({ compareIds }: { compareIds: string[] }) {
  const t = useTranslations("universities");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("actions.backToExplorer")}</span>
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("favourites.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("favourites.subtitle")}</p>
      </div>
      {compareIds.length >= 2 ? (
        <Button asChild size="sm">
          <Link href={`/universities/compare?ids=${compareIds.join(",")}`}>
            <GitCompare className="size-4" aria-hidden="true" />
            <span>{t("actions.compareNow")}</span>
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

export function FavouritesView({ items }: { items: UniversityListItem[] }) {
  const t = useTranslations("universities");
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const { pageItems, pagination } = useClientPagination(items, 12);

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id],
    );
  }

  return (
    <div className="space-y-5">
      <FavouritesHeader compareIds={compareIds} />
      {items.length === 0 ? (
        <EmptyState icon={<Star className="size-5" aria-hidden="true" />} title={t("favourites.emptyTitle")} description={t("favourites.emptyDescription")} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pageItems.map((item) => (
              <UniversityCardItem key={item.id} item={item} showCountry compareSelected={compareIds.includes(item.id)} onToggleCompare={toggleCompare} />
            ))}
          </div>
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
}
