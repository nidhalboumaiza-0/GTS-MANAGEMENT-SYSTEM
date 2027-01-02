import type { AppLocale } from "@/i18n/routing";
import {
  asString,
  formatActivityValue,
  getLocalizedConfigName,
  getLocalizedDocumentName,
} from "./format-values";
import type { ActivityLogItem, ActivityLookupMaps } from "./types";

export { formatActivityValue, parseChangesMap } from "./format-values";

export interface FormattedActivityChange {
  field: string;
  before: string;
  after: string;
}

export interface FormattedActivityEntry {
  summary: string;
  inlineTransition?: { before: string; after: string };
  changes: FormattedActivityChange[];
  itemHref: string | null;
  itemLabel: string | null;
}

export interface FormatActivityHelpers {
  unknownActor: string;
  aiActor?: string;
  unknownStudent: string;
  unknownDocument: string;
  unknownStaff: string;
  unknownConfig: string;
  emptyValue: string;
  boolTrue: string;
  boolFalse: string;
  roleLabel: (role: string) => string;
  docStatusLabel: (status: string) => string;
  fileStatusLabel: (status: string) => string;
  appStatusLabel?: (status: string) => string;
  fileKindLabel: (kind: string) => string;
  fieldLabel: (field: string) => string;
  message: (key: string, values: Record<string, string>) => string;
  itemLabelStudent: string;
  itemLabelStaff: string;
  itemLabelConfig: string;
}

const STUDENT_ACTIONS = new Set([
  "student_created",
  "student_updated",
  "student_reassigned",
  "student_archived",
  "student_unarchived",
  "student_deleted",
  "student_photo_added",
  "student_photo_updated",
  "student_photo_deleted",
]);
const STAFF_ACTIONS = new Set([
  "staff_created",
  "staff_updated",
  "staff_disabled",
  "staff_enabled",
  "password_reset",
]);
const SELF_AUTH_ACTIONS = new Set([
  "sign_in",
  "sign_out",
  "password_changed",
  "ai_budget_warning_80",
  "ai_budget_paused_100",
  "ai_budget_resumed",
  "email_sync_run",
  "email_retention_pruned",
]);
const FILE_ACTIONS = new Set([
  "document_file_uploaded",
  "document_file_deleted",
  "document_file_reused",
  "document_year_added",
  "file_download",
  "file_view",
]);
const APP_ENTITY_SET = new Set(["applications", "application_fees", "student_payments"]);
const APP_SUMMARY_ACTIONS = new Set([
  "application_created",
  "application_documents_updated",
  "application_updated",
  "application_deleted",
  "application_fee_recorded",
  "application_fee_updated",
  "application_fee_deleted",
  "fee_receipt_view",
  "fee_receipt_download",
  "student_payment_recorded",
  "student_payment_updated",
  "student_payment_deleted",
]);
const CONFIG_ENTITY_PATHS: Record<string, string> = {
  countries: "/config/countries",
  levels: "/config/levels",
  document_types: "/config/document-types",
  requirements: "/config/requirements",
  app_settings: "/config/settings",
  sync_runs: "/config/inbox",
  catalog_suggestions: "/catalog/updates",
};

function resolveStudentLink(item: ActivityLogItem, studentName: string, helpers: FormatActivityHelpers) {
  if (!item.student_id || item.action === "student_deleted" || !item.student_exists) return null;
  const suffix = APP_ENTITY_SET.has(item.entity)
    ? "?tab=applications"
    : item.entity === "emails"
      ? "?tab=emails"
      : "";
  return { itemHref: `/students/${item.student_id}${suffix}`, itemLabel: `${helpers.itemLabelStudent}: ${studentName}` };
}

function catalogEntityLink(item: ActivityLogItem, helpers: FormatActivityHelpers): { itemHref: string | null; itemLabel: string | null } | null {
  const base = item.details.kind === "training_center" ? "/training-centres" : "/universities";
  if (item.entity === "universities" && item.entity_id) {
    return { itemHref: `${base}/${item.entity_id}`, itemLabel: asString(item.details.name) ?? asString(item.details.target_name) ?? helpers.itemLabelConfig };
  }
  const uniId = asString(item.details.university_id);
  if (item.entity === "university_contacts" && uniId) {
    return { itemHref: `${base}/${uniId}`, itemLabel: helpers.itemLabelConfig };
  }
  if (item.entity === "university_reports") return { itemHref: "/universities/reports", itemLabel: helpers.itemLabelConfig };
  return null;
}

function resolveItemLink(
  item: ActivityLogItem,
  studentName: string,
  targetStaffName: string,
  helpers: FormatActivityHelpers,
): { itemHref: string | null; itemLabel: string | null } {
  const studentLink = resolveStudentLink(item, studentName, helpers);
  if (studentLink) return studentLink;
  if (item.entity === "profiles" && item.entity_id) {
    return { itemHref: `/staff/${item.entity_id}`, itemLabel: `${helpers.itemLabelStaff}: ${targetStaffName}` };
  }
  const catalogLink = catalogEntityLink(item, helpers);
  if (catalogLink) return catalogLink;
  const configHref = CONFIG_ENTITY_PATHS[item.entity];
  return configHref ? { itemHref: configHref, itemLabel: helpers.itemLabelConfig } : { itemHref: null, itemLabel: null };
}

function buildChangesList(
  item: ActivityLogItem,
  lookups: ActivityLookupMaps,
  helpers: FormatActivityHelpers,
): FormattedActivityChange[] {
  const skipStatus = item.action === "document_status_changed" || item.action === "application_status_changed";
  const changes: FormattedActivityChange[] = [];
  for (const [field, pair] of Object.entries(item.changes)) {
    if (skipStatus && field === "status") continue;
    changes.push({
      field: helpers.fieldLabel(field),
      before: formatActivityValue(field, pair.before, lookups, helpers),
      after: formatActivityValue(field, pair.after, lookups, helpers),
    });
  }
  return changes;
}

function formatStatusTransition(
  item: ActivityLogItem,
  names: { actor: string; student: string; document: string; university: string },
  helpers: FormatActivityHelpers,
): Pick<FormattedActivityEntry, "summary" | "inlineTransition"> {
  const isApp = item.action === "application_status_changed";
  const before = asString(item.changes.status?.before) ?? asString(item.details.old_status) ?? (isApp ? "preparing" : "missing");
  const after = asString(item.changes.status?.after) ?? asString(item.details.new_status) ?? (isApp ? "preparing" : "missing");
  const formatStatus = isApp ? (helpers.appStatusLabel ?? ((s: string) => s)) : helpers.docStatusLabel;
  return {
    summary: helpers.message(item.action, names),
    inlineTransition: { before: formatStatus(before), after: formatStatus(after) },
  };
}

const DIRECT_NAME_ACTIONS = new Set([
  "document_updated",
  "student_credentials_set",
  "student_credentials_changed",
  "student_credentials_viewed",
  "email_assigned",
  "email_attachment_viewed",
  "email_ai_auto_applied",
  "email_ai_undone",
  "email_ai_accepted",
  "email_ai_dismissed",
  "student_task_created",
  "student_task_completed",
  "student_task_reopened",
  "student_task_deleted",
  "catalog_contact_added",
  "catalog_contact_updated",
  "catalog_contact_deactivated",
  "catalog_suggestion_accepted",
  "catalog_suggestion_refused",
  ...STUDENT_ACTIONS,
  ...APP_SUMMARY_ACTIONS,
]);

function buildSummaryAndTransition(
  item: ActivityLogItem,
  names: { actor: string; student: string; document: string; university: string; targetStaff: string; config: string },
  helpers: FormatActivityHelpers,
): Pick<FormattedActivityEntry, "summary" | "inlineTransition"> {
  if (item.action === "document_status_changed" || item.action === "application_status_changed") {
    return formatStatusTransition(item, names, helpers);
  }
  if (FILE_ACTIONS.has(item.action)) {
    return { summary: helpers.message(item.action, { ...names, kind: helpers.fileKindLabel(asString(item.details.kind) ?? "original") }) };
  }
  if (DIRECT_NAME_ACTIONS.has(item.action)) return { summary: helpers.message(item.action, names) };
  if (STAFF_ACTIONS.has(item.action)) return { summary: helpers.message(item.action, { actor: names.actor, target: names.targetStaff }) };
  if (SELF_AUTH_ACTIONS.has(item.action)) return { summary: helpers.message(item.action, { actor: names.actor }) };
  if (item.action === "requirements_copied") {
    return { summary: helpers.message("requirements_copied", { actor: names.actor, mode: asString(item.details.mode) ?? "add", count: String(Number(item.details.targets_count ?? 0)) }) };
  }
  return { summary: helpers.message("generic", { actor: names.actor, action: item.action, target: names.config }) };
}

export function formatActivityEntry(
  item: ActivityLogItem,
  locale: AppLocale,
  lookups: ActivityLookupMaps,
  helpers: FormatActivityHelpers,
): FormattedActivityEntry {
  const isAiActor = item.details.by_ai === true;
  const fallbackActor = item.actor_name ?? (item.actor_id ? lookups.staffNames[item.actor_id] : null) ?? helpers.unknownActor;
  const actor = isAiActor ? (helpers.aiActor ?? "AI") : fallbackActor;
  const student = asString(item.details.student_name) ?? helpers.unknownStudent;
  const document = getLocalizedDocumentName(item.details, locale, helpers.unknownDocument);
  const staffFallback = item.entity === "profiles" && item.entity_id ? lookups.staffNames[item.entity_id] : null;
  const targetStaff = asString(item.details.target_name) ?? staffFallback ?? helpers.unknownStaff;
  const config = getLocalizedConfigName(item.details, locale, helpers.unknownConfig);
  const university = asString(item.details.university_name) ?? helpers.unknownConfig;
  const link = resolveItemLink(item, student, targetStaff, helpers);
  const changes = buildChangesList(item, lookups, helpers);
  const text = buildSummaryAndTransition(item, { actor, student, document, university, targetStaff, config }, helpers);
  return { ...text, changes, ...link };
}
