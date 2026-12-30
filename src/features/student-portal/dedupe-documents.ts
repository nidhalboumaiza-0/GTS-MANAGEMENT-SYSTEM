import type { z } from "zod";
import type { portalDocumentsResponseSchema, portalHomeResponseSchema } from "./schemas";

export type DocFileKind = "application" | "visa" | "scholarship";
export type PortalDocumentItem = z.infer<typeof portalDocumentsResponseSchema>["documents"][number];
export type PortalMissingDocItem = z.infer<typeof portalHomeResponseSchema>["missingDocs"][number];

export interface MergedPortalDocument extends PortalDocumentItem {
  fileKinds: DocFileKind[];
}

export interface MergedMissingDoc extends PortalMissingDocItem {
  fileKinds: DocFileKind[];
}

const FILE_KIND_ORDER: readonly DocFileKind[] = ["application", "visa", "scholarship"];

const STATUS_PRIORITY: Record<string, number> = {
  rejected: 0,
  to_translate: 1,
  received: 2,
  translated: 3,
  missing: 4,
  validated: 5,
};

export function normalizePortalFileKind(fileKind: string): DocFileKind {
  if (fileKind === "visa") return "visa";
  if (fileKind === "scholarship") return "scholarship";
  return "application";
}

function sortKinds(kinds: Set<DocFileKind>): DocFileKind[] {
  return FILE_KIND_ORDER.filter((k) => kinds.has(k));
}

function mergeFiles(lists: PortalDocumentItem["files"][]): PortalDocumentItem["files"] {
  const seen = new Set<string>();
  const out: PortalDocumentItem["files"] = [];
  for (const list of lists) {
    for (const f of list) {
      const key = f.originalName ? `${f.originalName}:${f.size}:${f.mimeType}` : f.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}

function pickPrimaryDoc(group: PortalDocumentItem[]): PortalDocumentItem {
  return [...group].sort((a, b) => {
    const statusDiff = (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9);
    if (statusDiff !== 0) return statusDiff;
    return FILE_KIND_ORDER.indexOf(normalizePortalFileKind(a.fileKind)) - FILE_KIND_ORDER.indexOf(normalizePortalFileKind(b.fileKind));
  })[0];
}

export function dedupePortalDocuments(docs: PortalDocumentItem[]): MergedPortalDocument[] {
  const groups = new Map<string, PortalDocumentItem[]>();
  for (const doc of docs) {
    const key = `${doc.code}::${(doc.yearLabel ?? "").trim().toLowerCase()}`;
    const arr = groups.get(key) ?? [];
    arr.push(doc);
    groups.set(key, arr);
  }

  return [...groups.values()].map((group) => {
    const primary = pickPrimaryDoc(group);
    const kindSet = new Set(group.map((d) => normalizePortalFileKind(d.fileKind)));
    const rejectionReason = group.find((d) => d.status === "rejected" && d.rejectionReason)?.rejectionReason ?? primary.rejectionReason;
    return {
      ...primary,
      isRequired: group.some((d) => d.isRequired),
      needsTranslation: group.some((d) => d.needsTranslation),
      canUpload: group.some((d) => d.canUpload),
      rejectionReason,
      files: mergeFiles(group.map((d) => d.files)),
      fileKinds: sortKinds(kindSet),
    };
  });
}

export function dedupeMissingDocs(docs: PortalMissingDocItem[]): MergedMissingDoc[] {
  const groups = new Map<string, PortalMissingDocItem[]>();
  for (const doc of docs) {
    const arr = groups.get(doc.code) ?? [];
    arr.push(doc);
    groups.set(doc.code, arr);
  }

  return [...groups.values()]
    .map((group) => {
      const sorted = [...group].sort((a, b) => (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9));
      const primary = sorted[0];
      const kindSet = new Set(group.map((d) => normalizePortalFileKind(d.fileKind)));
      const rejectionReason = group.find((d) => d.status === "rejected" && d.rejectionReason)?.rejectionReason ?? primary.rejectionReason;
      return { ...primary, rejectionReason, fileKinds: sortKinds(kindSet) };
    })
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "rejected" ? -1 : 1));
}
