import { describe, expect, it } from "vitest";
import {
  formatActivityEntry,
  parseChangesMap,
} from "@/features/activity/format-activity";
import type { ActivityLogItem, ActivityLookupMaps } from "@/features/activity";

const lookups: ActivityLookupMaps = {
  staffNames: {
    "staff-1": "Amine",
    "staff-2": "Sonia",
  },
  countryNames: {
    "country-fr": "France",
  },
  levelNames: {
    "level-master": "Master",
  },
};

function makeHelpers(locale: "en" | "fr" | "ar") {
  const statusMap = {
    en: { received: "Received", validated: "Validated" },
    fr: { received: "Reçu", validated: "Validé" },
    ar: { received: "مستلم", validated: "مصادق عليه" },
  }[locale];

  return {
    unknownActor: "System",
    unknownStudent: "Student",
    unknownDocument: "Document",
    unknownStaff: "Staff",
    unknownConfig: "Config",
    emptyValue: "Empty",
    boolTrue: "Yes",
    boolFalse: "No",
    roleLabel: (role: string) => role,
    docStatusLabel: (s: string) =>
      statusMap[s as keyof typeof statusMap] ?? s,
    fileStatusLabel: (s: string) => s,
    fileKindLabel: (k: string) => k,
    fieldLabel: (f: string) =>
      f === "passport_number" ? "Passport number" : f,
    message: (key: string, values: Record<string, string>) => {
      if (key === "document_status_changed") {
        return `${values.actor} changed ${values.document} of ${values.student}:`;
      }
      if (key === "student_updated") {
        return `${values.actor} updated ${values.student}`;
      }
      return `${values.actor}:${key}`;
    },
    itemLabelStudent: "Student file",
    itemLabelStaff: "Staff profile",
    itemLabelConfig: "Configuration",
  };
}

describe("activity formatting", () => {
  it("formats document_status_changed with before/after transition and student link", () => {
    const item: ActivityLogItem = {
      id: "log-1",
      actor_id: "staff-1",
      actor_name: "Amine",
      action: "document_status_changed",
      entity: "student_documents",
      entity_id: "doc-1",
      student_id: "student-1",
      student_exists: true,
      changes: parseChangesMap({
        status: { before: "received", after: "validated" },
      }),
      details: {
        student_name: "Seif",
        document_name_en: "Passport",
        document_name_fr: "Passeport",
        document_name_ar: "جواز السفر",
      },
      created_at: "2026-12-17T10:00:00Z",
    };

    const en = formatActivityEntry(item, "en", lookups, makeHelpers("en"));
    expect(en.summary).toBe("Amine changed Passport of Seif:");
    expect(en.inlineTransition).toEqual({
      before: "Received",
      after: "Validated",
    });
    expect(en.changes).toEqual([]);
    expect(en.itemHref).toBe("/students/student-1");

    const fr = formatActivityEntry(item, "fr", lookups, makeHelpers("fr"));
    expect(fr.summary).toBe("Amine changed Passeport of Seif:");
    expect(fr.inlineTransition).toEqual({ before: "Reçu", after: "Validé" });

    const ar = formatActivityEntry(item, "ar", lookups, makeHelpers("ar"));
    expect(ar.summary).toBe("Amine changed جواز السفر of Seif:");
    expect(ar.inlineTransition).toEqual({
      before: "مستلم",
      after: "مصادق عليه",
    });
  });

  it("preserves masked passport_number changes without exposing raw values", () => {
    const item: ActivityLogItem = {
      id: "log-2",
      actor_id: "staff-1",
      actor_name: "Amine",
      action: "student_updated",
      entity: "students",
      entity_id: "student-1",
      student_id: "student-1",
      student_exists: true,
      changes: parseChangesMap({
        passport_number: { before: "••••23", after: "••••89" },
      }),
      details: {
        student_name: "Seif",
      },
      created_at: "2026-12-17T10:05:00Z",
    };

    const formatted = formatActivityEntry(
      item,
      "en",
      lookups,
      makeHelpers("en"),
    );
    expect(formatted.changes).toEqual([
      { field: "Passport number", before: "••••23", after: "••••89" },
    ]);
  });
});
