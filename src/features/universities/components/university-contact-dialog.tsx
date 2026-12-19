"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { AppLocale } from "@/i18n/routing";
import type { UniversityContactItem } from "../catalog-types";
import { saveUniversityContactAction } from "../contacts-actions";

interface ContactDraft {
  office: string;
  personName: string;
  role: string;
  email: string;
  phone: string;
}

function ContactDialogFields({
  draft,
  onChange,
}: {
  draft: ContactDraft;
  onChange: (next: ContactDraft) => void;
}) {
  const t = useTranslations("universities");
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="contact-office" label={t("contacts.fields.office")}>
          <Input id="contact-office" value={draft.office} onChange={(e) => onChange({ ...draft, office: e.target.value })} placeholder={t("contacts.placeholders.office")} />
        </FormField>
        <FormField id="contact-person" label={t("contacts.fields.personName")}>
          <Input id="contact-person" value={draft.personName} onChange={(e) => onChange({ ...draft, personName: e.target.value })} placeholder={t("contacts.placeholders.personName")} />
        </FormField>
      </div>
      <FormField id="contact-role" label={t("contacts.fields.role")}>
        <Input id="contact-role" value={draft.role} onChange={(e) => onChange({ ...draft, role: e.target.value })} placeholder={t("contacts.placeholders.role")} />
      </FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="contact-email" label={t("contacts.fields.email")}>
          <Input id="contact-email" type="email" dir="ltr" value={draft.email} onChange={(e) => onChange({ ...draft, email: e.target.value })} placeholder={t("contacts.placeholders.email")} />
        </FormField>
        <FormField id="contact-phone" label={t("contacts.fields.phone")}>
          <Input id="contact-phone" dir="ltr" value={draft.phone} onChange={(e) => onChange({ ...draft, phone: e.target.value })} placeholder={t("contacts.placeholders.phone")} />
        </FormField>
      </div>
    </>
  );
}

function ContactDialogForm({
  universityId,
  editing,
  onClose,
}: {
  universityId: string;
  editing: UniversityContactItem | null;
  onClose: () => void;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);
  const [draft, setDraft] = React.useState<ContactDraft>({
    office: editing?.office ?? "",
    personName: editing?.personName ?? "",
    role: editing?.role ?? "",
    email: editing?.email ?? "",
    phone: editing?.phone ?? "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await saveUniversityContactAction({ contactId: editing?.id, universityId, ...draft, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("contacts.savedToast"), tone: "success" });
    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
      <ContactDialogFields draft={draft} onChange={setDraft} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={pending}>{t("contacts.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function UniversityContactDialog({
  open,
  universityId,
  editing,
  onOpenChange,
}: {
  open: boolean;
  universityId: string;
  editing: UniversityContactItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("universities");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? t("contacts.editTitle") : t("contacts.addTitle")}</DialogTitle>
          <DialogDescription>{t("contacts.dialogHint")}</DialogDescription>
        </DialogHeader>
        <ContactDialogForm key={`${open}-${editing?.id ?? "new"}`} universityId={universityId} editing={editing} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
