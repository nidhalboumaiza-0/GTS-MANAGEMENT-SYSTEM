import "server-only";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { buildCsvDocument } from "@/lib/csv";
import { KNOWN_ACTION_KEYS, KNOWN_FIELD_KEYS } from "./constants";
import { formatActivityEntry, type FormatActivityHelpers } from "./format-activity";
import { getActivityHistory } from "./queries";
import type { ActivityHistoryFilters } from "./types";

const DOC_STATUS_SET = new Set(["missing", "received", "to_translate", "translated", "validated", "rejected"]);
const FILE_STATUS_SET = new Set(["open", "completed", "archived"]);
const APP_STATUS_SET = new Set(["preparing", "submitted", "accepted", "refused", "withdrawn"]);

async function buildServerActivityHelpers(locale: AppLocale): Promise<FormatActivityHelpers> {
  const [t, tAuth, tStatuses] = await Promise.all([
    getTranslations({ locale, namespace: "activity" }),
    getTranslations({ locale, namespace: "auth" }),
    getTranslations({ locale, namespace: "statuses" }),
  ]);

  return {
    unknownActor: t("fallbacks.unknownActor"),
    unknownStudent: t("fallbacks.unknownStudent"),
    unknownDocument: t("fallbacks.unknownDocument"),
    unknownStaff: t("fallbacks.unknownStaff"),
    unknownConfig: t("fallbacks.unknownConfig"),
    emptyValue: t("fallbacks.emptyValue"),
    boolTrue: t("values.yes"),
    boolFalse: t("values.no"),
    roleLabel: (role) => (role === "admin" || role === "employee" ? tAuth(`roles.${role}`) : role),
    docStatusLabel: (s) => (DOC_STATUS_SET.has(s) ? tStatuses(`document.${s}`) : s),
    fileStatusLabel: (s) => (FILE_STATUS_SET.has(s) ? tStatuses(`file.${s}`) : s),
    appStatusLabel: (s) => (APP_STATUS_SET.has(s) ? tStatuses(`application.${s}`) : s),
    fileKindLabel: (k) => (k === "translation" ? t("kinds.translation") : t("kinds.original")),
    fieldLabel: (f) => (KNOWN_FIELD_KEYS.has(f) ? t(`fields.${f}`) : f),
    message: (key, values) => t(`messages.${key}`, values),
    itemLabelStudent: t("items.student"),
    itemLabelStaff: t("items.staff"),
    itemLabelConfig: t("items.config"),
  };
}

async function formatActivityCsvRows(
  locale: AppLocale,
  filters: ActivityHistoryFilters,
) {
  const [data, helpers, t] = await Promise.all([
    getActivityHistory(locale, { ...filters, limit: 2000 }, "api"),
    buildServerActivityHelpers(locale),
    getTranslations({ locale, namespace: "activity" }),
  ]);

  const headers = [
    t("csv.timestamp"),
    t("csv.actor"),
    t("csv.action"),
    t("csv.entity"),
    t("csv.target"),
    t("csv.summary"),
    t("csv.changes"),
  ];
  const csvRows = data.items.map((item) => {
    const formatted = formatActivityEntry(item, locale, data.lookups, helpers);
    const actionLabel = KNOWN_ACTION_KEYS.has(item.action) ? t(`actions.${item.action}`) : item.action;
    const changesStr = formatted.changes.map((c) => `${c.field}: ${c.before} -> ${c.after}`).join("; ");
    return [
      item.created_at,
      item.actor_name ?? helpers.unknownActor,
      actionLabel,
      item.entity,
      formatted.itemLabel ?? "",
      formatted.summary,
      changesStr,
    ];
  });
  return { csv: buildCsvDocument(headers, csvRows), rowCount: data.items.length };
}

export async function generateActivityCsvExport(
  locale: AppLocale,
  filters: ActivityHistoryFilters,
): Promise<{ csv: string; filename: string }> {
  const session = await requireAdmin({ mode: "api", locale });
  const { csv, rowCount } = await formatActivityCsvRows(locale, filters);

  await session.supabase.rpc("log_activity", {
    p_action: "export",
    p_entity: "activity_log",
    p_details: {
      row_count: rowCount,
      locale,
      filters: {
        actorId: filters.actorId ?? null,
        action: filters.action ?? null,
        studentId: filters.studentId ?? null,
        fromDate: filters.fromDate ?? null,
        toDate: filters.toDate ?? null,
      },
    },
  });

  const dateTag = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(new Date());
  return { csv, filename: `activity-log-${dateTag}.csv` };
}
