"use client";

import * as React from "react";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { CatalogSuggestionItem, CatalogSuggestionStatus } from "../catalog-types";
import { acceptCatalogSuggestionAction, refuseCatalogSuggestionAction } from "../suggestions-actions";

const CURRENCY_DECIMALS: Record<string, number> = { TND: 3, EUR: 2, CHF: 2, RON: 2, USD: 2, GBP: 2, CAD: 2 };
const STATUS_TONE: Record<CatalogSuggestionStatus, "warning" | "danger" | "success" | "neutral"> = {
  pending: "warning",
  conflict: "danger",
  accepted: "success",
  refused: "neutral",
};

function formatMinor(amount: number, currency: string, locale: AppLocale): string {
  const upper = currency.trim().toUpperCase();
  const decimals = CURRENCY_DECIMALS[upper] ?? 2;
  const intlLoc = locale === "ar" ? "ar-TN" : locale === "fr" ? "fr-FR" : "en-GB";
  try {
    return new Intl.NumberFormat(intlLoc, { style: "currency", currency: upper, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount / 10 ** decimals);
  } catch {
    return `${(amount / 10 ** decimals).toFixed(decimals)} ${upper}`;
  }
}

function formatObjectSuggestionValue(o: Record<string, unknown>, locale: AppLocale): string | null {
  if (typeof o.amount === "number" && typeof o.currency === "string") return formatMinor(o.amount, o.currency, locale);
  if (typeof o.name === "string") return o.name;
  if (typeof o.date === "string") return o.label ? `${String(o.label)}: ${o.date}` : o.date;
  const contactParts = [o.office, o.personName, o.role, o.email, o.phone].filter((v): v is string => typeof v === "string" && Boolean(v.trim()));
  return contactParts.length > 0 ? contactParts.join(" · ") : null;
}

function formatSuggestionValue(value: unknown, locale: AppLocale, emptyText: string): string {
  if (value === null || value === undefined || value === "") return emptyText;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.length === 0 ? emptyText : value.map(String).join(", ");
  if (typeof value === "object") {
    return formatObjectSuggestionValue(value as Record<string, unknown>, locale) ?? JSON.stringify(value);
  }
  return JSON.stringify(value);
}

function SuggestionDiffBoxes({ oldValue, newValue }: { oldValue: unknown; newValue: unknown }) {
  const t = useTranslations("universities.catalogUpdates");
  const locale = useLocale() as AppLocale;
  const emptyText = t("emptyValue");
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="rounded-control border border-border bg-surface-subtle p-3">
        <p className="text-xs font-semibold text-muted-foreground">{t("oldValue")}</p>
        <p dir="auto" className="mt-1 break-words text-sm text-foreground">{formatSuggestionValue(oldValue, locale, emptyText)}</p>
      </div>
      <div className="rounded-control border border-primary-border bg-primary-subtle p-3">
        <p className="text-xs font-semibold text-primary">{t("newValue")}</p>
        <p dir="auto" className="mt-1 break-words text-sm font-medium text-foreground">{formatSuggestionValue(newValue, locale, emptyText)}</p>
      </div>
    </div>
  );
}

function SuggestionSourcesFooter({ item }: { item: CatalogSuggestionItem }) {
  const t = useTranslations("universities.catalogUpdates");
  const format = useFormatter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-2">
        <span>{t("sources")}:</span>
        {item.sourceEmails.length === 0 ? (
          <span>{t("noVisibleSource")}</span>
        ) : (
          item.sourceEmails.map((em) => (
            <Link key={em.id} href={em.studentId ? `/students/${em.studentId}?tab=emails&email=${em.id}` : "/emails"} className="rounded-control border border-border px-2 py-0.5 text-primary hover:underline">
              {em.subject || format.dateTime(new Date(em.receivedAt), { dateStyle: "short", timeZone: "Africa/Tunis" })}
            </Link>
          ))
        )}
      </div>
      {item.decidedAt && item.decidedByName ? (
        <span>{t("decidedBy", { name: item.decidedByName, date: format.dateTime(new Date(item.decidedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" }) })}</span>
      ) : null}
    </div>
  );
}

function SuggestionCard({
  item, isAdmin, busyId, onAccept, onRefuse,
}: {
  item: CatalogSuggestionItem; isAdmin: boolean; busyId: string | null;
  onAccept: (id: string) => void; onRefuse: (id: string) => void;
}) {
  const t = useTranslations("universities.catalogUpdates");
  const canDecide = isAdmin && !item.entityDeleted && (item.status === "pending" || item.status === "conflict");
  const displayName = item.entityDeleted || !item.entityName ? t("deletedEntity") : item.entityName;
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[item.status]}>
              {item.status === "conflict" ? <AlertTriangle className="size-3" aria-hidden="true" /> : null}
              <span>{t(`statuses.${item.status}`)}</span>
            </Badge>
            <Badge tone="neutral">{t(`entityTypes.${item.entityType}`)}</Badge>
            <Badge tone="neutral">{t(`fields.${item.field}`, { defaultValue: item.field })}</Badge>
            <Badge tone="info">{t("timesSeen", { count: item.timesSeen })}</Badge>
          </div>
          <CardTitle className="text-base">
            {item.entityHref && !item.entityDeleted ? (
              <Link href={item.entityHref} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline">
                <span>{displayName}</span><ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <span className={item.entityDeleted ? "text-muted-foreground" : undefined}>{displayName}</span>
            )}
          </CardTitle>
        </div>
        {canDecide ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" disabled={busyId === item.id} onClick={() => onAccept(item.id)}><Check className="size-3.5" aria-hidden="true" /><span>{t("actions.accept")}</span></Button>
            <Button type="button" size="sm" variant="outline" disabled={busyId === item.id} onClick={() => onRefuse(item.id)}><X className="size-3.5" aria-hidden="true" /><span>{t("actions.refuse")}</span></Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        <SuggestionDiffBoxes oldValue={item.oldValue} newValue={item.newValue} />
        <SuggestionSourcesFooter item={item} />
      </CardContent>
    </Card>
  );
}

function buildUpdatesHref(status: string, page: number) {
  const sp = new URLSearchParams();
  if (status !== "open") sp.set("status", status);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/catalog/updates?${qs}` : "/catalog/updates";
}

export function CatalogUpdatesView({
  items, total, page, pageSize, statusFilter, isAdmin,
}: {
  items: CatalogSuggestionItem[]; total: number; page: number; pageSize: number;
  statusFilter: "open" | CatalogSuggestionStatus | "all"; isAdmin: boolean;
}) {
  const t = useTranslations("universities.catalogUpdates");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  async function decide(id: string, fn: () => Promise<{ ok?: boolean; errorKey?: string }>, toastKey: string) {
    setBusyId(id);
    const res = await fn();
    setBusyId(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(toastKey), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{isAdmin ? t("subtitleAdmin") : t("subtitleStaff")}</p>
        </div>
        <Tabs value={statusFilter} onValueChange={(v) => router.push(buildUpdatesHref(v, 1))}>
          <TabsList>
            <TabsTrigger value="open">{t("filters.open")}</TabsTrigger>
            <TabsTrigger value="conflict">{t("filters.conflict")}</TabsTrigger>
            <TabsTrigger value="accepted">{t("filters.accepted")}</TabsTrigger>
            <TabsTrigger value="refused">{t("filters.refused")}</TabsTrigger>
            <TabsTrigger value="all">{t("filters.all")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <SuggestionCard key={item.id} item={item} isAdmin={isAdmin} busyId={busyId} onAccept={(id) => void decide(id, () => acceptCatalogSuggestionAction({ suggestionId: id, locale }), "acceptedToast")} onRefuse={(id) => void decide(id, () => refuseCatalogSuggestionAction({ suggestionId: id, locale }), "refusedToast")} />
          ))}
        </div>
      )}
      {totalPages > 1 ? <Pagination page={page} totalPages={totalPages} totalItems={total} pageSize={pageSize} getHref={(p) => buildUpdatesHref(statusFilter, p)} /> : null}
    </div>
  );
}
