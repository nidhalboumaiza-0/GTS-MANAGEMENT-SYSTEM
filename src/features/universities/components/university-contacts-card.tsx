"use client";

import * as React from "react";
import { Building, Check, Copy, Mail, Pencil, Phone, Plus, Power, RotateCcw, Sparkles } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { undoEmailAiChangeAction } from "@/features/emails";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { UniversityContactItem } from "../catalog-types";
import { setUniversityContactActiveAction } from "../contacts-actions";
import { UniversityContactDialog } from "./university-contact-dialog";

function ContactCopyChip({
  value,
  copied,
  label,
  icon,
  onCopy,
}: {
  value: string;
  copied: boolean;
  label: string;
  icon: "mail" | "phone";
  onCopy: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {icon === "mail" ? <Mail className="size-3.5 text-muted-foreground" aria-hidden="true" /> : <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />}
      <span dir="ltr" className="font-mono text-xs sm:text-sm">{value}</span>
      <Button type="button" variant="ghost" size="sm" className="h-7 px-2" aria-label={label} onClick={onCopy}>
        {copied ? <Check className="size-3.5 text-success" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      </Button>
    </span>
  );
}

function ContactRowActions({
  contact,
  isAdmin,
  busyId,
  onEdit,
  onToggleActive,
  onUndoAi,
}: {
  contact: UniversityContactItem;
  isAdmin: boolean;
  busyId: string | null;
  onEdit: (c: UniversityContactItem) => void;
  onToggleActive: (c: UniversityContactItem) => void;
  onUndoAi: (changeId: string) => void;
}) {
  const t = useTranslations("universities");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {contact.canUndoAi && contact.aiChangeId ? (
        <Button type="button" variant="outline" size="sm" disabled={busyId === contact.aiChangeId} onClick={() => contact.aiChangeId && onUndoAi(contact.aiChangeId)}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{t("contacts.undoAi")}</span>
        </Button>
      ) : null}
      {isAdmin ? (
        <>
          <Button type="button" variant="outline" size="sm" aria-label={t("contacts.edit")} onClick={() => onEdit(contact)}>
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busyId === contact.id} aria-label={contact.isActive ? t("contacts.deactivate") : t("contacts.activate")} onClick={() => onToggleActive(contact)}>
            <Power className="size-3.5" aria-hidden="true" />
          </Button>
        </>
      ) : null}
    </div>
  );
}

function ContactMetaBadges({ contact }: { contact: UniversityContactItem }) {
  const t = useTranslations("universities");
  const title = contact.office || contact.personName || contact.email || contact.phone || "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-medium text-foreground">{title}</span>
      {contact.personName && contact.office ? <span className="text-sm text-muted-foreground">— {contact.personName}</span> : null}
      {contact.role ? <Badge tone="neutral">{contact.role}</Badge> : null}
      {contact.createdByAi ? <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{t("contacts.aiBadge")}</span></Badge> : null}
      {!contact.isActive ? <Badge tone="warning">{t("statuses.inactive")}</Badge> : null}
      <Badge tone="neutral">{t("contacts.timesSeen", { count: contact.timesSeen })}</Badge>
    </div>
  );
}

function ContactRow({
  contact, isAdmin, busyId, copiedKey, onCopy, onEdit, onToggleActive, onUndoAi,
}: {
  contact: UniversityContactItem; isAdmin: boolean; busyId: string | null; copiedKey: string | null;
  onCopy: (key: string, value: string) => void; onEdit: (c: UniversityContactItem) => void;
  onToggleActive: (c: UniversityContactItem) => void; onUndoAi: (changeId: string) => void;
}) {
  const t = useTranslations("universities");
  const format = useFormatter();
  const formattedLastSeen = format.dateTime(new Date(contact.lastSeenAt), { dateStyle: "medium", timeZone: "Africa/Tunis" });

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-subtle p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <ContactMetaBadges contact={contact} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {contact.email ? <ContactCopyChip icon="mail" value={contact.email} copied={copiedKey === `email-${contact.id}`} label={t("contacts.copyEmail")} onCopy={() => onCopy(`email-${contact.id}`, contact.email ?? "")} /> : null}
          {contact.phone ? <ContactCopyChip icon="phone" value={contact.phone} copied={copiedKey === `phone-${contact.id}`} label={t("contacts.copyPhone")} onCopy={() => onCopy(`phone-${contact.id}`, contact.phone ?? "")} /> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{t("contacts.lastSeen", { date: formattedLastSeen })}</span>
          {contact.sourceEmailStudentId && contact.sourceEmailId ? (
            <Link href={`/students/${contact.sourceEmailStudentId}?tab=emails&email=${contact.sourceEmailId}`} className="text-primary hover:underline">{t("contacts.sourceEmail")}</Link>
          ) : null}
        </div>
      </div>
      <ContactRowActions contact={contact} isAdmin={isAdmin} busyId={busyId} onEdit={onEdit} onToggleActive={onToggleActive} onUndoAi={onUndoAi} />
    </div>
  );
}

function ContactsCardHeader({ count, isAdmin, onAdd }: { count: number; isAdmin: boolean; onAdd: () => void }) {
  const t = useTranslations("universities");
  return (
    <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
      <CardTitle className="flex items-center gap-2 text-base">
        <Building className="size-4 text-primary" aria-hidden="true" />
        <span>{t("contacts.title")} ({count})</span>
      </CardTitle>
      {isAdmin ? (
        <Button type="button" size="sm" variant="outline" onClick={onAdd}>
          <Plus className="size-3.5" aria-hidden="true" /><span>{t("contacts.addButton")}</span>
        </Button>
      ) : null}
    </CardHeader>
  );
}

export function UniversityContactsCard({
  universityId,
  contacts,
  isAdmin,
}: {
  universityId: string;
  contacts: UniversityContactItem[];
  isAdmin: boolean;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<UniversityContactItem | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  async function runMut(id: string, fn: () => Promise<{ errorKey?: string }>, toastKey: string) {
    setBusyId(id);
    const res = await fn();
    setBusyId(null);
    if (res.errorKey) return toast({ title: t("errors.actionFailed"), tone: "danger" });
    toast({ title: t(toastKey), tone: "success" });
    router.refresh();
  }

  return (
    <Card>
      <ContactsCardHeader count={contacts.length} isAdmin={isAdmin} onAdd={() => { setEditing(null); setDialogOpen(true); }} />
      <CardContent>
        {contacts.length === 0 ? <EmptyState icon={<Mail className="size-5" aria-hidden="true" />} title={t("contacts.emptyTitle")} description={t("contacts.emptyDescription")} /> : (
          <div className="space-y-2.5">
            {contacts.map((c) => (
              <ContactRow key={c.id} contact={c} isAdmin={isAdmin} busyId={busyId} copiedKey={copiedKey} onCopy={handleCopy} onEdit={(item) => { setEditing(item); setDialogOpen(true); }} onToggleActive={(item) => void runMut(item.id, () => setUniversityContactActiveAction({ contactId: item.id, universityId, isActive: !item.isActive, locale }), item.isActive ? "contacts.deactivatedToast" : "contacts.activatedToast")} onUndoAi={(id) => void runMut(id, () => undoEmailAiChangeAction({ changeId: id, locale }), "contacts.undoneToast")} />
            ))}
          </div>
        )}
      </CardContent>
      {isAdmin ? <UniversityContactDialog open={dialogOpen} universityId={universityId} editing={editing} onOpenChange={setDialogOpen} /> : null}
    </Card>
  );
}
