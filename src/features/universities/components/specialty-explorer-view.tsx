"use client";

import { ArrowLeft, BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { useClientPagination } from "@/components/ui/use-pagination";
import { Link } from "@/i18n/navigation";
import type { SpecialtyCountryGroup, SpecialtySummaryItem } from "../types";
import { UniversityCardItem } from "./university-badges";

function GroupUniversities({ universities }: { universities: SpecialtyCountryGroup["universities"] }) {
  const { pageItems, pagination } = useClientPagination(universities, 9);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {pageItems.map((u) => (
          <UniversityCardItem key={u.id} item={u} />
        ))}
      </div>
      <Pagination {...pagination} />
    </div>
  );
}

export function SpecialtyIndexView({ fields }: { fields: SpecialtySummaryItem[] }) {
  const t = useTranslations("universities");
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("actions.backToExplorer")}</span>
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("specialties.indexTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("specialties.indexSubtitle")}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => (
          <Link key={f.id} href={`/universities/fields/${f.code}`}>
            <Card className="transition-colors duration-fast hover:bg-muted/40">
              <CardHeader className="flex flex-row items-center justify-between gap-2 py-4">
                <CardTitle className="text-sm font-semibold">{f.name}</CardTitle>
                <Badge tone="info">{f.universityCount}</Badge>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function SpecialtyDetailView({
  field,
  groups,
  totalCount,
}: {
  field: { id: string; code: string; name: string };
  groups: SpecialtyCountryGroup[];
  totalCount: number;
}) {
  const t = useTranslations("universities");
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities/fields">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("specialties.backToIndex")}</span>
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{field.name}</h1>
          <Badge tone="neutral">{t("country.totalCount", { count: totalCount })}</Badge>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-5" aria-hidden="true" />}
          title={t("empty.title")}
          description={t("empty.description")}
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.countryId} className="space-y-3">
              <div className="flex items-center gap-2 border-b border-border pb-2">
                <CountryLabel code={group.countryCode} name={group.countryName} size="sm" />
                <Badge tone="neutral">{group.universities.length}</Badge>
              </div>
              <GroupUniversities universities={group.universities} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
