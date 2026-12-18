"use client";

import { AlertTriangle, Banknote, Clock, FileWarning, Plane } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryFlag } from "@/components/ui/country-flag";
import { formatCurrencyAmount } from "@/features/applications";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { DashboardNeedsAttention } from "../types";

function AttentionCardShell({
  title, count, href, icon, emptyLabel, hasRows, children,
}: {
  title: string; count: number; href: string; icon: React.ReactNode; emptyLabel: string; hasRows: boolean; children: React.ReactNode;
}) {
  const format = useFormatter();
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">{icon}<span>{title}</span></CardTitle>
        <Link href={href} className="rounded-badge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Badge tone={count > 0 ? "warning" : "neutral"} className="tabular-nums hover:opacity-85">{format.number(count)}</Badge>
        </Link>
      </CardHeader>
      <CardContent>
        {hasRows ? <ul className="divide-y divide-border">{children}</ul> : <p className="py-4 text-sm text-muted-foreground">{emptyLabel}</p>}
      </CardContent>
    </Card>
  );
}

function StudentRowIdentity({
  studentId, fullName, photoUrl, countryCode, tab, extra,
}: {
  studentId: string; fullName: string; photoUrl?: string | null; countryCode: string; tab?: "all" | "mine"; extra?: React.ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Link href={`/students/${studentId}`} className="shrink-0 rounded-full">
        <StudentAvatar name={fullName} photoUrl={photoUrl} seed={studentId} size="md" />
      </Link>
      <Link href={buildStudentsHref({ tab, countryCode })} aria-label={countryCode.toUpperCase()} className="shrink-0 rounded-sm hover:opacity-80">
        <CountryFlag code={countryCode} size="sm" />
      </Link>
      <Link href={`/students/${studentId}`} className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline">
        {fullName}
      </Link>
      {extra}
    </span>
  );
}

function MissingDocsCard({ data, tab }: { data: DashboardNeedsAttention; tab: "all" | "mine" }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  return (
    <AttentionCardShell
      title={t("attention.missingDocs")} count={data.missing_docs_count} href={buildStudentsHref({ tab, missingDocs: true })}
      icon={<FileWarning className="size-4 text-warning" aria-hidden="true" />} emptyLabel={t("attention.noneMissing")} hasRows={data.missing_docs.length > 0}
    >
      {data.missing_docs.map((row) => (
        <li key={row.student_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
          <StudentRowIdentity studentId={row.student_id} fullName={row.full_name} photoUrl={row.photo_url} countryCode={row.country_code} tab={tab} />
          <Link href={`/students/${row.student_id}`} className="shrink-0 text-end text-xs text-muted-foreground tabular-nums hover:text-primary hover:underline">
            {t("attention.missingMeta", { missing: row.missing_count, rejected: row.rejected_count, since: format.dateTime(new Date(row.since_at), { dateStyle: "short" }) })}
          </Link>
        </li>
      ))}
    </AttentionCardShell>
  );
}

function ExpiringPassportsCard({ data, warningMonths, tab }: { data: DashboardNeedsAttention; warningMonths: number; tab: "all" | "mine" }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  return (
    <AttentionCardShell
      title={t("attention.expiringPassports", { months: warningMonths })} count={data.expiring_passports_count} href={buildStudentsHref({ tab, passportExpiring: true })}
      icon={<AlertTriangle className="size-4 text-danger" aria-hidden="true" />} emptyLabel={t("attention.noneExpiring")} hasRows={data.expiring_passports.length > 0}
    >
      {data.expiring_passports.map((row) => (
        <li key={row.student_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
          <StudentRowIdentity
            studentId={row.student_id} fullName={row.full_name} photoUrl={row.photo_url} countryCode={row.country_code} tab={tab}
            extra={row.masked_passport ? <span className="font-mono text-xs text-muted-foreground" dir="ltr">{row.masked_passport}</span> : null}
          />
          <Link href={`/students/${row.student_id}`} className="shrink-0 rounded-badge hover:opacity-85">
            <Badge tone={row.is_expired ? "danger" : "warning"} className="tabular-nums">
              {format.dateTime(new Date(`${row.passport_expiry}T00:00:00Z`), { dateStyle: "short", timeZone: "UTC" })}
            </Badge>
          </Link>
        </li>
      ))}
    </AttentionCardShell>
  );
}

function UnreadyVisasCard({ data, tab }: { data: DashboardNeedsAttention; tab: "all" | "mine" }) {
  const t = useTranslations("dashboard");
  return (
    <AttentionCardShell
      title={t("attention.unreadyVisas")} count={data.unready_visas_count} href={buildStudentsHref({ tab, hasVisa: "yes", visaStatus: "open" })}
      icon={<Plane className="size-4 text-info" aria-hidden="true" />} emptyLabel={t("attention.noneVisas")} hasRows={data.unready_visas.length > 0}
    >
      {data.unready_visas.map((row, idx) => (
        <li key={`${row.student_id}-${row.visa_type}-${idx}`} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
          <StudentRowIdentity studentId={row.student_id} fullName={row.full_name} photoUrl={row.photo_url} countryCode={row.country_code} tab={tab} />
          <Link href={`/students/${row.student_id}?tab=visa`} className="shrink-0 text-xs text-muted-foreground tabular-nums hover:text-primary hover:underline">
            {row.visa_type} ({row.pending_count}/{row.total_required_count})
          </Link>
        </li>
      ))}
    </AttentionCardShell>
  );
}

function OverdueFeesCard({ data, tab }: { data: DashboardNeedsAttention; tab: "all" | "mine" }) {
  const t = useTranslations("dashboard");
  const locale = useLocale() as AppLocale;
  return (
    <AttentionCardShell
      title={t("attention.overdueFees")} count={data.overdue_fees_count} href={buildStudentsHref({ tab, owedOnly: true, owedDays: 30 })}
      icon={<Banknote className="size-4 text-warning" aria-hidden="true" />} emptyLabel={t("attention.noneOverdue")} hasRows={data.overdue_fees.length > 0}
    >
      {data.overdue_fees.map((row) => (
        <li key={row.student_id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
          <StudentRowIdentity studentId={row.student_id} fullName={row.full_name} photoUrl={row.photo_url} countryCode={row.country_code} tab={tab} />
          <Link href={`/students/${row.student_id}?tab=applications`} className="inline-flex shrink-0 items-center gap-1.5 text-xs text-danger tabular-nums hover:underline">
            <Clock className="size-3.5" aria-hidden="true" />
            <span>{t("attention.daysOverdue", { days: row.days_overdue })}</span>
            <span>·</span>
            <span>{row.owed_by_currency.map((c) => formatCurrencyAmount(c.owed_minor, c.currency, locale)).join(" / ")}</span>
          </Link>
        </li>
      ))}
    </AttentionCardShell>
  );
}

export function DashboardAttentionLists({
  needsAttention, warningMonths, isEmployee,
}: {
  needsAttention: DashboardNeedsAttention; warningMonths: number; isEmployee: boolean;
}) {
  const t = useTranslations("dashboard");
  const tab = isEmployee ? "mine" : "all";
  return (
    <section aria-label={t("attention.sectionLabel")} className="space-y-3">
      <h2 className="text-lg font-semibold text-foreground">{t("attention.sectionLabel")}</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MissingDocsCard data={needsAttention} tab={tab} />
        <ExpiringPassportsCard data={needsAttention} warningMonths={warningMonths} tab={tab} />
        <UnreadyVisasCard data={needsAttention} tab={tab} />
        <OverdueFeesCard data={needsAttention} tab={tab} />
      </div>
    </section>
  );
}
