"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

interface AgencyDetailProps {
  agency: { id: string; slug: string; name: string; saas_name: string; primary_color: string; default_locale: string; is_active: boolean; onboarding_completed: boolean; created_at: string };
  directors: Array<{ id: string; full_name: string; is_active: boolean }>;
  employees: Array<{ id: string; full_name: string; is_active: boolean }>;
  students: Array<{ id: string; first_name: string; last_name: string; status: string; assignedToName: string | null; registered_on: string }>;
}

function SimpleListCard({ title, emptyText, children, isEmpty }: { title: string; emptyText: string; children: React.ReactNode; isEmpty: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>{isEmpty ? <p className="text-sm text-muted-foreground">{emptyText}</p> : <ul className="divide-y divide-border">{children}</ul>}</CardContent>
    </Card>
  );
}

export function SuperAdminAgencyDetailView({ agency, directors, employees, students }: AgencyDetailProps) {
  const t = useTranslations("superAdmin");
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/super-admin/agencies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t("agencies.backToList")}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="size-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: agency.primary_color }} aria-hidden="true" />
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{agency.name}</h1>
          <Badge tone={agency.onboarding_completed ? "success" : "warning"}>
            {t(agency.onboarding_completed ? "badges.configured" : "badges.pendingOnboarding")}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{`${agency.saas_name} • ${agency.slug} • ${agency.primary_color}`}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SimpleListCard title={`${t("nav.directors")} (${directors.length})`} emptyText={t("common.empty")} isEmpty={directors.length === 0}>
          {directors.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <span className="font-medium text-foreground">{d.full_name}</span>
              <Badge tone={d.is_active ? "success" : "neutral"}>{t(d.is_active ? "badges.active" : "badges.inactive")}</Badge>
            </li>
          ))}
        </SimpleListCard>
        <SimpleListCard title={`${t("nav.employees")} (${employees.length})`} emptyText={t("common.empty")} isEmpty={employees.length === 0}>
          {employees.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <span className="font-medium text-foreground">{e.full_name}</span>
              <Badge tone={e.is_active ? "success" : "neutral"}>{t(e.is_active ? "badges.active" : "badges.inactive")}</Badge>
            </li>
          ))}
        </SimpleListCard>
      </div>
      <SimpleListCard title={`${t("nav.students")} (${students.length})`} emptyText={t("common.empty")} isEmpty={students.length === 0}>
        {students.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <div>
              <p className="font-medium text-foreground">{`${s.first_name} ${s.last_name}`}</p>
              <p className="text-xs text-muted-foreground">{s.assignedToName ?? "—"}</p>
            </div>
            <Badge tone="neutral">{s.status}</Badge>
          </li>
        ))}
      </SimpleListCard>
    </div>
  );
}
