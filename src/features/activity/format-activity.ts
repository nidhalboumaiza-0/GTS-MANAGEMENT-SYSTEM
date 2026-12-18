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
]);
const STAFF_ACTIONS = new Set([
  "staff_created",
  "staff_updated",
  "staff_disabled",
  "staff_enabled",
  "password_reset",
]);
const SELF_AUTH_ACTIONS = new Set(["sign_in", "sign_out", "password_changed"]);
const FILE_ACTIONS = new Set([
  "document_file_uploaded",
  "document_file_deleted",
  "file_download",
  "file_view",
]);
const CONFIG_ENTITY_PATHS: Record<string, string> = {
  countries: "/config/countries",
  levels: "/config/levels",
  document_types: "/config/document-types",
  requirements: "/config/requirements",
  app_settings: "/config/settings",
};

function resolveItemLink(
  item: ActivityLogItem,
  studentName: string,
  targetStaffName: string,
  helpers: FormatActivityHelpers,
): { itemHref: string | null; itemLabel: string | null } {
  if (
    item.student_id &&
    item.action !== "student_deleted" &&
    item.student_exists
  ) {
    return {
      itemHref: `/students/${item.student_id}`,
      itemLabel: `${helpers.itemLabelStudent}: ${studentName}`,
    };
  }
  if (item.entity === "profiles" && item.entity_id) {
    return {
      itemHref: `/staff/${item.entity_id}`,
      itemLabel: `${helpers.itemLabelStaff}: ${targetStaffName}`,
    };
  }
  if (item.entity === "universities" && item.entity_id) {
    const uniName = asString(item.details.name) ?? asString(item.details.target_name) ?? helpers.itemLabelConfig;
    return { itemHref: `/universities/${item.entity_id}`, itemLabel: uniName };
  }
  if (item.entity === "university_reports") {
    return { itemHref: "/universities/reports", itemLabel: helpers.itemLabelConfig };
  }
  if (item.entity in CONFIG_ENTITY_PATHS) {
    return {
      itemHref: CONFIG_ENTITY_PATHS[item.entity],
      itemLabel: helpers.itemLabelConfig,
    };
  }
  return { itemHref: null, itemLabel: null };
}

function buildChangesList(
  item: ActivityLogItem,
  lookups: ActivityLookupMaps,
  helpers: FormatActivityHelpers,
): FormattedActivityChange[] {
  const changes: FormattedActivityChange[] = [];
  for (const [field, pair] of Object.entries(item.changes)) {
    if (item.action === "document_status_changed" && field === "status") {
      continue;
    }
    changes.push({
      field: helpers.fieldLabel(field),
      before: formatActivityValue(field, pair.before, lookups, helpers),
      after: formatActivityValue(field, pair.after, lookups, helpers),
    });
  }
  return changes;
}

function formatDocumentStatusTransition(
  item: ActivityLogItem,
  names: { actor: string; student: string; document: string },
  helpers: FormatActivityHelpers,
): Pick<FormattedActivityEntry, "summary" | "inlineTransition"> {
  const before =
    asString(item.changes.status?.before) ??
    asString(item.details.old_status) ??
    "missing";
  const after =
    asString(item.changes.status?.after) ??
    asString(item.details.new_status) ??
    "missing";
  return {
    summary: helpers.message("document_status_changed", names),
    inlineTransition: {
      before: helpers.docStatusLabel(before),
      after: helpers.docStatusLabel(after),
    },
  };
}

function buildSummaryAndTransition(
  item: ActivityLogItem,
  names: {
    actor: string;
    student: string;
    document: string;
    targetStaff: string;
    config: string;
  },
  helpers: FormatActivityHelpers,
): Pick<FormattedActivityEntry, "summary" | "inlineTransition"> {
  if (item.action === "document_status_changed") {
    return formatDocumentStatusTransition(item, names, helpers);
  }
  if (FILE_ACTIONS.has(item.action)) {
    const kind = helpers.fileKindLabel(asString(item.details.kind) ?? "original");
    return { summary: helpers.message(item.action, { ...names, kind }) };
  }
  if (item.action === "document_updated" || STUDENT_ACTIONS.has(item.action)) {
    return { summary: helpers.message(item.action, names) };
  }
  if (STAFF_ACTIONS.has(item.action)) {
    return {
      summary: helpers.message(item.action, { actor: names.actor, target: names.targetStaff }),
    };
  }
  if (SELF_AUTH_ACTIONS.has(item.action)) {
    return { summary: helpers.message(item.action, { actor: names.actor }) };
  }
  if (item.action === "requirements_copied") {
    const count = String(Number(item.details.targets_count ?? 0));
    const mode = asString(item.details.mode) ?? "add";
    return {
      summary: helpers.message("requirements_copied", {
        actor: names.actor,
        mode,
        count,
      }),
    };
  }
  return {
    summary: helpers.message("generic", { actor: names.actor, action: item.action, target: names.config }),
  };
}

export function formatActivityEntry(
  item: ActivityLogItem,
  locale: AppLocale,
  lookups: ActivityLookupMaps,
  helpers: FormatActivityHelpers,
): FormattedActivityEntry {
  const actor =
    item.actor_name ??
    (item.actor_id ? lookups.staffNames[item.actor_id] : null) ??
    helpers.unknownActor;
  const student = asString(item.details.student_name) ?? helpers.unknownStudent;
  const document = getLocalizedDocumentName(
    item.details,
    locale,
    helpers.unknownDocument,
  );
  const targetStaff =
    asString(item.details.target_name) ??
    (item.entity === "profiles" && item.entity_id
      ? lookups.staffNames[item.entity_id]
      : null) ??
    helpers.unknownStaff;
  const config = getLocalizedConfigName(
    item.details,
    locale,
    helpers.unknownConfig,
  );

  const link = resolveItemLink(item, student, targetStaff, helpers);
  const changes = buildChangesList(item, lookups, helpers);
  const text = buildSummaryAndTransition(
    item,
    { actor, student, document, targetStaff, config },
    helpers,
  );

  return { ...text, changes, ...link };
}
