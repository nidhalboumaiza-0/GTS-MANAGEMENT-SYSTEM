import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogUpdatesView, type CatalogSuggestionStatus } from "@/features/universities";
import { getCatalogUpdatesList } from "@/features/universities/suggestions-queries";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("catalogUpdatesTitle"), description: t("description") };
}

const VALID_FILTERS = new Set(["open", "pending", "conflict", "accepted", "refused", "all"]);

export default async function CatalogUpdatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  await requireUser({ locale: activeLocale });

  const rawStatus = sp.status ?? "open";
  const statusFilter = (VALID_FILTERS.has(rawStatus) ? rawStatus : "open") as "open" | CatalogSuggestionStatus | "all";
  const parsedPage = Number.parseInt(sp.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const data = await getCatalogUpdatesList(activeLocale, statusFilter, page);

  return (
    <CatalogUpdatesView
      items={data.items}
      total={data.total}
      page={data.page}
      pageSize={data.pageSize}
      statusFilter={statusFilter}
      isAdmin={data.isAdmin}
    />
  );
}
