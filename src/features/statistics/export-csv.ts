import "server-only";
import { formatCurrencyAmount } from "@/features/applications";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { buildCsvDocument } from "@/lib/csv";
import { getStatisticsPageBundle } from "./queries";
import type { StatisticsFilterState, StatisticsPageBundle } from "./types";

function extractPrimaryTabRows(bundle: StatisticsPageBundle) {
  const tab = bundle.filters.tab;
  if (tab === "overview" && bundle.overview) {
    return {
      headers: ["Section", "Label", "Count", "Previous"],
      rows: [
        ...bundle.overview.registrations_series.map((r) => ["Timeline", r.bucket, r.count, r.previous_count ?? ""]),
        ...bundle.overview.by_country.map((c) => ["Country", `${c.name} (${c.code.toUpperCase()})`, c.count, ""]),
        ...bundle.overview.by_level.map((l) => ["Level", l.name, l.count, ""]),
        ...bundle.overview.by_field.map((f) => ["Field", f.name, f.count, ""]),
        ...(bundle.overview.by_study_path ?? []).map((p) => ["StudyPath", p.study_path, p.count, ""]),
      ],
    };
  }
  if (tab === "applications" && bundle.applications) {
    return {
      headers: ["Section", "Name", "Country", "Applications", "Accepted", "Decided"],
      rows: [
        ...(bundle.applications.by_kind ?? []).map((k) => ["Type", k.kind, "", k.total_apps, k.accepted_count, k.decided_count]),
        ...bundle.applications.top_universities.map((u) => ["University", u.university_name, u.country_code.toUpperCase(), u.total_apps, u.accepted_count, u.decided_count]),
        ...(bundle.applications.top_centres ?? []).map((c) => ["TrainingCentre", c.centre_name, c.country_code.toUpperCase(), c.total_apps, c.accepted_count, c.decided_count]),
        ...(bundle.applications.top_domains ?? []).map((d) => ["Domain", d.name, "", d.total_apps, d.accepted_count, ""]),
      ],
    };
  }
  if (tab === "documents" && bundle.documents) {
    return {
      headers: ["Group", "Label", "Count"],
      rows: [
        ...bundle.documents.top_missing.map((d) => ["Missing", d.name, d.count]),
        ...bundle.documents.rejected_by_type.map((d) => ["Rejected", d.name, d.count]),
        ...bundle.documents.rejection_reasons.map((r) => ["Reason", r.reason, r.count]),
      ],
    };
  }
  return null;
}

function extractTabRows(bundle: StatisticsPageBundle, locale: AppLocale): { headers: string[]; rows: Array<Array<string | number>> } {
  const primary = extractPrimaryTabRows(bundle);
  if (primary) return primary;
  const tab = bundle.filters.tab;
  if (tab === "finance" && bundle.finance) {
    return {
      headers: ["Currency", "0-30", "31-60", "61-90", "90+"],
      rows: bundle.finance.ageing_by_currency.map((a) => [
        a.currency,
        formatCurrencyAmount(a.bucket_0_30, a.currency, locale),
        formatCurrencyAmount(a.bucket_31_60, a.currency, locale),
        formatCurrencyAmount(a.bucket_61_90, a.currency, locale),
        formatCurrencyAmount(a.bucket_90_plus, a.currency, locale),
      ]),
    };
  }
  if (tab === "team" && bundle.team) {
    return {
      headers: ["Staff", "Active", "Students", "Completed", "Avg days", "Applications", "Validated docs"],
      rows: bundle.team.members.map((m) => [m.full_name, m.is_active ? "Yes" : "No", m.students_count, m.completed_files, m.avg_complete_days, m.applications_sent, m.docs_validated]),
    };
  }
  if (tab === "visa_scholarships" && bundle.visaScholarships) {
    return {
      headers: ["Group", "Label", "Total", "Open", "Completed"],
      rows: [
        ...bundle.visaScholarships.visa_by_country.map((v) => ["Visa country", `${v.name} (${v.code.toUpperCase()})`, v.total_count, v.open_count, v.completed_count]),
        ...bundle.visaScholarships.scholarships.map((s) => ["Scholarship", s.name, s.total_files, s.open_count, s.completed_count]),
      ],
    };
  }
  return { headers: ["No data"], rows: [] };
}

export async function generateStatisticsCsvExport(
  locale: AppLocale,
  filters: StatisticsFilterState,
): Promise<{ csv: string; filename: string }> {
  const session = await requireAdmin({ mode: "api", locale });
  const bundle = await getStatisticsPageBundle(locale, filters);
  const { headers, rows } = extractTabRows(bundle, locale);
  const csv = buildCsvDocument(headers, rows);

  await session.supabase.rpc("log_activity", {
    p_action: "export",
    p_entity: "statistics",
    p_details: {
      row_count: rows.length,
      locale,
      tab: bundle.filters.tab,
      start: bundle.range.start,
      end: bundle.range.end,
      institution_kind: bundle.filters.institutionKind ?? "all",
    },
  });

  return { csv, filename: `statistics-${bundle.filters.tab}-${bundle.range.start}.csv` };
}
