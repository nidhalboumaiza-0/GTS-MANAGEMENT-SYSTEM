"use client";

import * as React from "react";
import { AlertCircle, Calendar, ChevronDown, ChevronUp, ExternalLink, Inbox, Sparkles } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { DomainSuggestionBar } from "@/features/universities";
import type { DigestEmailItem, DigestFilterParams, DigestStudentGroup, DigestStudentOption } from "../digest-queries";
import { studentEmailHref } from "../mail-params";
import type { SyncHealthStatus } from "../sync-status";
import { ImportanceBadge } from "./importance-badge";
import { LastRunStatusLine, SyncStatusBanner } from "./sync-status-banner";
import { SkippedAttachmentsBadge } from "./skipped-attachments-badge";

const DIGEST_CATEGORIES = ["acceptance", "refusal", "documents_requested", "payment_requested", "interview_invitation", "visa_update", "refund", "deadline", "info", "other"] as const;

function DigestItemBadges({ item }: { item: DigestEmailItem }) {
  const t = useTranslations("emails.digest");
  const tCat = useTranslations("emails.aiCategories");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {item.category ? <Badge tone="neutral">{tCat(item.category as (typeof DIGEST_CATEGORIES)[number])}</Badge> : null}
      {item.urgency === "high" ? <Badge tone="danger"><AlertCircle className="size-3" aria-hidden="true" /><span>{t("urgentBadge")}</span></Badge> : null}
      {item.autoAppliedCount > 0 ? <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{t("autoAppliedBadge", { count: item.autoAppliedCount })}</span></Badge> : null}
      {item.deadline ? <Badge tone="warning"><Calendar className="size-3" aria-hidden="true" /><span>{t("deadlineBadge", { date: item.deadline })}</span></Badge> : null}
      <ImportanceBadge score={item.importance} reason={item.importanceReason} />
      <SkippedAttachmentsBadge meta={item.aiAttachmentMeta} />
    </div>
  );
}

function DigestItemCard({ item }: { item: DigestEmailItem }) {
  const t = useTranslations("emails.digest");
  const format = useFormatter();
  const [showOriginal, setShowOriginal] = React.useState(false);
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface-subtle p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <DigestItemBadges item={item} />
          <p className="text-sm font-medium text-foreground">{item.subject}</p>
          <p className="text-xs text-muted-foreground">{item.sender} · {format.dateTime(new Date(item.receivedAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
            <span>{showOriginal ? t("hideOriginal") : t("showOriginal")}</span>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={studentEmailHref(item.studentId, item.id)}><span>{t("openEmail")}</span><ExternalLink className="size-3.5" aria-hidden="true" /></Link>
          </Button>
        </div>
      </div>
      {item.summary ? <p dir="auto" className="text-sm text-foreground">{item.summary}</p> : null}
      {showOriginal ? <pre dir="auto" className="max-h-60 overflow-auto whitespace-pre-wrap rounded-control border border-border bg-surface p-3 font-mono text-xs text-foreground">{item.bodyText || t("noOriginalText")}</pre> : null}
    </div>
  );
}

function DigestFiltersBar(p: { filters: DigestFilterParams; appliedFrom: string; appliedTo: string; students: DigestStudentOption[] }) {
  const t = useTranslations("emails.digest");
  const tCat = useTranslations("emails.aiCategories");
  const router = useRouter();
  const [from, setFrom] = React.useState(p.appliedFrom);
  const [to, setTo] = React.useState(p.appliedTo);
  const [studentId, setStudentId] = React.useState(p.filters.studentId ?? "");
  const [category, setCategory] = React.useState(p.filters.category ?? "");
  const [urgentOnly, setUrgentOnly] = React.useState(Boolean(p.filters.urgentOnly));
  function apply(e: React.FormEvent) {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    if (studentId) sp.set("studentId", studentId);
    if (category) sp.set("category", category);
    if (urgentOnly) sp.set("urgent", "1");
    router.push(sp.toString() ? `/digest?${sp.toString()}` : "/digest");
  }
  return (
    <form onSubmit={apply} className="grid grid-cols-1 gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
      <div className="lg:col-span-2"><FormField id="digest-from" label={t("filters.from")}><Input id="digest-from" type="date" dir="ltr" placeholder="2026-12-01" value={from} onChange={(e) => setFrom(e.target.value)} /></FormField></div>
      <div className="lg:col-span-2"><FormField id="digest-to" label={t("filters.to")}><Input id="digest-to" type="date" dir="ltr" placeholder="2026-12-20" value={to} onChange={(e) => setTo(e.target.value)} /></FormField></div>
      <div className="lg:col-span-2">
        <FormField id="digest-student" label={t("filters.student")}>
          <select id="digest-student" value={studentId} onChange={(e) => setStudentId(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground sm:min-h-control">
            <option value="">{t("filters.allStudents")}</option>
            {p.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </FormField>
      </div>
      <div className="lg:col-span-3">
        <FormField id="digest-category" label={t("filters.category")}>
          <select id="digest-category" value={category} onChange={(e) => setCategory(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground sm:min-h-control">
            <option value="">{t("filters.allCategories")}</option>
            {DIGEST_CATEGORIES.map((c) => <option key={c} value={c}>{tCat(c)}</option>)}
          </select>
        </FormField>
      </div>
      <label className="flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-control lg:col-span-2"><input type="checkbox" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} className="size-4 accent-primary" /><span>{t("filters.urgentOnly")}</span></label>
      <div className="lg:col-span-1"><Button type="submit" className="w-full">{t("filters.apply")}</Button></div>
    </form>
  );
}

function DigestGroupCard({ group }: { group: DigestStudentGroup }) {
  const t = useTranslations("emails.digest");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Link href={`/students/${group.studentId}`} className="hover:text-primary hover:underline">{group.studentName}</Link>
          {group.isOwnStudent ? <Badge tone="info">{t("ownStudent")}</Badge> : null}
          {group.hasUrgent ? <Badge tone="danger">{t("urgentBadge")}</Badge> : null}
        </CardTitle>
        <Badge tone="neutral">{group.items.length}</Badge>
      </CardHeader>
      <CardContent className="space-y-2.5">{group.items.map((item) => <DigestItemCard key={item.id} item={item} />)}</CardContent>
    </Card>
  );
}

export function DailyDigestView(p: { groups: DigestStudentGroup[]; students: DigestStudentOption[]; domainSuggestions?: Array<{ domain: string; emailId: string }>; totalItems: number; filters: DigestFilterParams; appliedFrom: string; appliedTo: string; isAdmin: boolean; syncStatus: SyncHealthStatus; }) {
  const t = useTranslations("emails.digest");
  const suggestions = p.domainSuggestions ?? [];
  return (
    <div className="space-y-5">
      {!p.isAdmin ? <SyncStatusBanner status={p.syncStatus} isAdmin={false} /> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle", { count: p.totalItems })}</p>
        </div>
        <LastRunStatusLine status={p.syncStatus} />
      </div>
      <DigestFiltersBar filters={p.filters} appliedFrom={p.appliedFrom} appliedTo={p.appliedTo} students={p.students} />
      {suggestions.length > 0 ? (
        <div className="space-y-2">
          {suggestions.map((s) => <DomainSuggestionBar key={s.domain} domain={s.domain} emailId={s.emailId} />)}
        </div>
      ) : null}
      {p.groups.length === 0 ? <EmptyState icon={<Inbox className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} /> : <div className="space-y-4">{p.groups.map((g) => <DigestGroupCard key={g.studentId} group={g} />)}</div>}
    </div>
  );
}
