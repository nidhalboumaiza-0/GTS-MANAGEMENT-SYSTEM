"use client";

import { Banknote, Coins } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyAmount } from "@/features/applications";
import { buildStudentsHref } from "@/features/students";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { AdminDashboardData } from "../types";
import { formatYearMonth } from "./dashboard-charts";

function FeesPaidByMonthCard({ feesByMonth }: { feesByMonth: AdminDashboardData["applications"]["fees_paid_by_month"] }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const locale = useLocale() as AppLocale;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Coins className="size-4 text-primary" aria-hidden="true" />
          <span>{t("finance.paidByMonth")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {feesByMonth.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.finance")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {feesByMonth.map((row) => {
              const [yStr, mStr] = row.month.split("-");
              const y = Number.parseInt(yStr ?? "", 10);
              const mo = Number.parseInt(mStr ?? "", 10);
              const href = Number.isInteger(y) && Number.isInteger(mo)
                ? `/students/registrations?year=${y}&month=${mo}`
                : "/students/registrations";
              return (
                <li key={`${row.month}-${row.currency}`} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <Link href={href} className="text-sm font-medium text-foreground hover:text-primary hover:underline">
                    {formatYearMonth(row.month, format)} · {row.currency}
                  </Link>
                  <Link href={buildStudentsHref({ owedOnly: true })} className="font-semibold tabular-nums text-foreground hover:text-primary hover:underline" dir="ltr">
                    {formatCurrencyAmount(row.total_minor, row.currency, locale)}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function OwedByCurrencyCard({ owedByCurrency }: { owedByCurrency: AdminDashboardData["applications"]["owed_by_currency"] }) {
  const t = useTranslations("dashboard");
  const locale = useLocale() as AppLocale;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Banknote className="size-4 text-warning" aria-hidden="true" />
          <span>{t("finance.owedByCurrency")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {owedByCurrency.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty.owed")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {owedByCurrency.map((row) => (
              <li key={row.currency} className="py-2 first:pt-0 last:pb-0">
                <Link href={buildStudentsHref({ owedOnly: true })} className="flex items-center justify-between gap-2 rounded-control px-1 py-1 hover:bg-muted/60">
                  <span className="inline-flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{row.currency}</span>
                    <Badge tone="warning" className="tabular-nums">{t("finance.studentsOwedCount", { count: row.students_count })}</Badge>
                  </span>
                  <span className="font-semibold tabular-nums text-danger" dir="ltr">
                    {formatCurrencyAmount(row.total_owed_minor, row.currency, locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardFinanceSection({
  feesByMonth,
  owedByCurrency,
}: {
  feesByMonth: AdminDashboardData["applications"]["fees_paid_by_month"];
  owedByCurrency: AdminDashboardData["applications"]["owed_by_currency"];
}) {
  const t = useTranslations("dashboard");
  return (
    <section aria-label={t("finance.sectionLabel")} className="space-y-3">
      <h2 className="text-lg font-semibold text-foreground">{t("finance.sectionLabel")}</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <FeesPaidByMonthCard feesByMonth={feesByMonth} />
        <OwedByCurrencyCard owedByCurrency={owedByCurrency} />
      </div>
    </section>
  );
}
