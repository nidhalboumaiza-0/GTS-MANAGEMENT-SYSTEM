"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { AiUsageByFeatureRow, AiUsageByModelRow, AiUsageByUserRow } from "../types";

function TokenCells({ input, cached, output, cost, fmtNum, fmtUsd }: { input: number; cached: number; output: number; cost: number; fmtNum: (n: number) => string; fmtUsd: (n: number) => string }) {
  return (
    <>
      <td className="px-3 py-2 text-end tabular-nums text-muted-foreground">{fmtNum(input)}</td>
      <td className="px-3 py-2 text-end tabular-nums text-muted-foreground">{fmtNum(cached)}</td>
      <td className="px-3 py-2 text-end tabular-nums text-muted-foreground">{fmtNum(output)}</td>
      <td className="px-3 py-2 text-end font-semibold tabular-nums text-foreground" dir="ltr">{fmtUsd(cost)}</td>
    </>
  );
}

function BreakdownMetricCard({
  title,
  labelHeader,
  rows,
  mono,
}: {
  title: string;
  labelHeader: string;
  rows: Array<{ label: string; callsCount: number; inputTokens: number; cachedTokens: number; outputTokens: number; costUsd: number }>;
  mono?: boolean;
}) {
  const t = useTranslations("aiUsage");
  const format = useFormatter();
  const fmtNum = (n: number) => format.number(n);
  const fmtUsd = (n: number) => format.number(n, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="py-2 text-start font-medium">{labelHeader}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.calls")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.inputTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.cachedTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.outputTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.cost")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className={mono ? "py-2 font-mono text-xs text-foreground" : "py-2 font-medium text-foreground"} dir={mono ? "ltr" : undefined}>{r.label}</td>
                <td className="px-3 py-2 text-end tabular-nums">{fmtNum(r.callsCount)}</td>
                <TokenCells input={r.inputTokens} cached={r.cachedTokens} output={r.outputTokens} cost={r.costUsd} fmtNum={fmtNum} fmtUsd={fmtUsd} />
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

export function BreakdownFeatureModelTables({
  byFeature,
  byModel,
}: {
  byFeature: AiUsageByFeatureRow[];
  byModel: AiUsageByModelRow[];
}) {
  const t = useTranslations("aiUsage");
  const featureRows = byFeature.map((r) => ({ ...r, label: r.feature }));
  const modelRows = byModel.map((r) => ({ ...r, label: r.model }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <BreakdownMetricCard title={t("tables.byFeatureTitle")} labelHeader={t("columns.feature")} rows={featureRows} />
      <BreakdownMetricCard title={t("tables.byModelTitle")} labelHeader={t("columns.model")} rows={modelRows} mono />
    </div>
  );
}

export function BreakdownUserTable({ byUser }: { byUser: AiUsageByUserRow[] }) {
  const t = useTranslations("aiUsage");
  const format = useFormatter();
  const fmtNum = (n: number) => format.number(n);
  const fmtUsd = (n: number) => format.number(n, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("tables.byUserTitle")}</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="py-2 text-start font-medium">{t("columns.user")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.calls")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.offTopic")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.inputTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.cachedTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.outputTokens")}</th>
              <th className="px-3 py-2 text-end font-medium">{t("columns.cost")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {byUser.map((r) => (
              <tr key={r.userId ?? "system"}>
                <td className="py-2 font-medium text-foreground">
                  {r.userId && r.fullName ? (
                    <Link href={`/staff/${r.userId}`} className="hover:text-primary hover:underline">{r.fullName}</Link>
                  ) : (
                    <span>{t("systemJobsLabel")}</span>
                  )}
                </td>
                <td className="px-3 py-2 text-end tabular-nums">{fmtNum(r.callsCount)}</td>
                <td className="px-3 py-2 text-end tabular-nums">
                  <Badge tone={r.offTopicCount > 0 ? "warning" : "neutral"}>{fmtNum(r.offTopicCount)}</Badge>
                </td>
                <TokenCells input={r.inputTokens} cached={r.cachedTokens} output={r.outputTokens} cost={r.costUsd} fmtNum={fmtNum} fmtUsd={fmtUsd} />
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
