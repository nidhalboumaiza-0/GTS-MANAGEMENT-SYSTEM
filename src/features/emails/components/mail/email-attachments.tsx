"use client";

import { ExternalLink, File, FileImage, FileText, Paperclip } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { EmailAttachmentMeta, EmailListItem } from "../../types";
import { normalizeSkipReason } from "../skipped-attachments-badge";
import { PaneSection } from "@/components/ui/pane-section";

function AttachmentIcon({ contentType }: { contentType: string }) {
  const Icon = contentType.startsWith("image/") ? FileImage : /pdf|word|text/.test(contentType) ? FileText : File;
  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

function fileExtension(name: string): string | null {
  const ext = name.includes(".") ? name.split(".").at(-1) : null;
  return ext && ext.length <= 5 ? ext.toUpperCase() : null;
}

function useFileSize() {
  const format = useFormatter();
  return (bytes: number) => {
    const isLarge = bytes >= 1024 * 1024;
    return format.number(isLarge ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024), {
      style: "unit",
      unit: isLarge ? "megabyte" : "kilobyte",
      maximumFractionDigits: isLarge ? 1 : 0,
    });
  };
}

export function EmailAttachments({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const formatSize = useFileSize();
  if (email.attachments.length === 0) return null;
  const skipped = new Map((email.aiAttachmentMeta?.skipped ?? []).map((s) => [s.name, normalizeSkipReason(s.reason)]));

  function describe(att: EmailAttachmentMeta) {
    const reason = skipped.get(att.name);
    const facts = [fileExtension(att.name), formatSize(att.size)].filter(Boolean).join(" · ");
    return { facts, note: reason ? t("pane.notReadByAi", { reason: t(`skippedAttachments.reasons.${reason}`) }) : null };
  }

  return (
    <PaneSection icon={Paperclip} title={t("pane.attachmentsTitle", { count: email.attachments.length })}>
      <ul className="grid gap-2 md:grid-cols-2">
        {email.attachments.map((att) => {
          const { facts, note } = describe(att);
          return (
            <li key={att.part}>
              <a
                href={`/api/emails/${email.id}/attachments/${encodeURIComponent(att.part)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-full min-h-touch items-center gap-3 rounded-control border border-border px-3 py-2 transition-colors duration-fast hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <AttachmentIcon contentType={att.contentType} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground" title={att.name}><bdi dir="ltr">{att.name}</bdi></span>
                  <span className="block text-xs text-muted-foreground"><bdi>{facts}</bdi></span>
                  {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
                </span>
                <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>
    </PaneSection>
  );
}
