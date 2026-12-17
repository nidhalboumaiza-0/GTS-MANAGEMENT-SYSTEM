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
  inlineTransition?: {
    before: string;
    after: string;
  };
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

const CONFIG_ENTITIES = new Set([
  "countries",
  "levels",
  "document_types",
  "requirements",
  "app_settings",
]);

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
  if (CONFIG_ENTITIES.has(item.entity)) {
    return { itemHref: null, itemLabel: helpers.itemLabelConfig };
  }
  return { itemHref: null, itemLabel: null };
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

  const studentName =
    asString(item.details.student_name) ?? helpers.unknownStudent;
  const documentName = getLocalizedDocumentName(
    item.details,
    locale,
    helpers.unknownDocument,
  );
  const targetStaffName =
    asString(item.details.target_name) ??
    (item.entity === "profiles" && item.entity_id
      ? lookups.staffNames[item.entity_id]
      : null) ??
    helpers.unknownStaff;
  const configName = getLocalizedConfigName(
    item.details,
    locale,
    helpers.unknownConfig,
  );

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

  const { itemHref, itemLabel } = resolveItemLink(
    item,
    studentName,
    targetStaffName,
    helpers,
  );

  if (item.action === "document_status_changed") {
    const rawBefore =
      asString(item.changes.status?.before) ??
      asString(item.details.old_status) ??
      "missing";
    const rawAfter =
      asString(item.changes.status?.after) ??
      asString(item.details.new_status) ??
      "missing";

    return {
      summary: helpers.message("document_status_changed", {
        actor,
        document: documentName,
        student: studentName,
      }),
      inlineTransition: {
        before: helpers.docStatusLabel(rawBefore),
        after: helpers.docStatusLabel(rawAfter),
      },
      changes,
      itemHref,
      itemLabel,
    };
  }

  if (
    item.action === "document_file_uploaded" ||
    item.action === "document_file_deleted"
  ) {
    const kind = helpers.fileKindLabel(
      asString(item.details.kind) ?? "original",
    );
    return {
      summary: helpers.message(item.action, {
        actor,
        kind,
        document: documentName,
        student: studentName,
      }),
      changes,
      itemHref,
      itemLabel,
    };
  }

  if (item.action === "document_updated") {
    return {
      summary: helpers.message("document_updated", {
        actor,
        document: documentName,
        student: studentName,
      }),
      changes,
      itemHref,
      itemLabel,
    };
  }

  if (STUDENT_ACTIONS.has(item.action)) {
    return {
      summary: helpers.message(item.action, { actor, student: studentName }),
      changes,
      itemHref,
      itemLabel,
    };
  }

  if (STAFF_ACTIONS.has(item.action)) {
    return {
      summary: helpers.message(item.action, { actor, target: targetStaffName }),
      changes,
      itemHref,
      itemLabel,
    };
  }

  if (SELF_AUTH_ACTIONS.has(item.action)) {
    return {
      summary: helpers.message(item.action, { actor }),
      changes,
      itemHref: null,
      itemLabel: null,
    };
  }

  return {
    summary: helpers.message("generic", {
      actor,
      action: item.action,
      target: configName,
    }),
    changes,
    itemHref,
    itemLabel,
  };
}
