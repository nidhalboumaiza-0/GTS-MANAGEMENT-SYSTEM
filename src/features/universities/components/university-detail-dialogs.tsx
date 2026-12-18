"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { addUniversityProgramAction, reportUniversityAction } from "../actions";
import { mergeUniversitiesAction } from "../admin-actions";
import type { UniversityFieldOption, UniversityLevelOption, UniversityPickerOption } from "../types";

function ReportDialogForm({
  message, pending, onMessageChange, onSubmit, onCancel,
}: {
  message: string; pending: boolean; onMessageChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
}) {
  const t = useTranslations("universities");
  const tCommon = useTranslations("common");
  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <textarea
        rows={4} required minLength={3} value={message} onChange={(e) => onMessageChange(e.target.value)}
        placeholder={t("dialogs.report.placeholder")} aria-label={t("dialogs.report.messageLabel")}
        className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending || message.trim().length < 3}>{pending ? t("dialogs.report.submitting") : t("dialogs.report.confirm")}</Button>
      </DialogFooter>
    </form>
  );
}

export function ReportOutdatedDialog({
  open, universityId, universityName, onOpenChange,
}: {
  open: boolean; universityId: string; universityName: string; onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [message, setMessage] = React.useState("");
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 3) return;
    setPending(true);
    const res = await reportUniversityAction({ universityId, message: message.trim(), locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    setMessage("");
    onOpenChange(false);
    toast({ title: t("toasts.reportedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.report.title", { name: universityName })}</DialogTitle>
          <DialogDescription>{t("dialogs.report.description")}</DialogDescription>
        </DialogHeader>
        <ReportDialogForm message={message} pending={pending} onMessageChange={setMessage} onSubmit={(e) => void handleSubmit(e)} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function MergeUniversityDialog({
  open, sourceId, sourceName, options, onOpenChange,
}: {
  open: boolean; sourceId: string; sourceName: string; options: UniversityPickerOption[]; onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("universities");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [targetId, setTargetId] = React.useState("");
  const [pending, setPending] = React.useState(false);

  async function handleMerge() {
    if (!targetId) return;
    setPending(true);
    const res = await mergeUniversitiesAction({ sourceId, targetId, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    onOpenChange(false);
    toast({ title: t("toasts.mergedTitle"), tone: "success" });
    router.push(`/universities/${targetId}`);
  }

  const targetOptions = options.filter((o) => o.id !== sourceId).map((o) => ({ value: o.id, label: `${o.name} (${o.countryName})` }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.merge.title", { name: sourceName })}</DialogTitle>
          <DialogDescription>{t("dialogs.merge.description")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2">
          <label className="text-sm font-medium text-foreground">{t("dialogs.merge.targetLabel")}</label>
          <Combobox value={targetId} onValueChange={setTargetId} options={targetOptions} placeholder={t("dialogs.merge.targetPlaceholder")} searchPlaceholder={t("dialogs.merge.targetSearchPlaceholder")} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{tCommon("cancel")}</Button>
          <Button type="button" variant="destructive" disabled={pending || !targetId} onClick={() => void handleMerge()}>
            {pending ? t("dialogs.merge.submitting") : t("dialogs.merge.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddProgramFormFields({
  levels, fields, pending, onCancel, onSubmit,
}: {
  levels: UniversityLevelOption[]; fields: UniversityFieldOption[]; pending: boolean;
  onCancel: () => void; onSubmit: (val: { name: string; levelId: string; studyFieldId: string; teachingLanguage: string }) => void;
}) {
  const t = useTranslations("universities");
  const tCommon = useTranslations("common");
  const [name, setName] = React.useState("");
  const [levelId, setLevelId] = React.useState("");
  const [fieldId, setFieldId] = React.useState("");
  const [lang, setLang] = React.useState("");

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit({ name, levelId, studyFieldId: fieldId, teachingLanguage: lang }); }} className="mt-4 space-y-3">
      <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("dialogs.program.namePlaceholder")} aria-label={t("dialogs.program.nameLabel")} />
      <Select value={levelId || "none"} onValueChange={(v) => setLevelId(v === "none" ? "" : v)}>
        <SelectTrigger aria-label={t("filters.levelLabel")}><SelectValue placeholder={t("filters.allLevels")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{t("filters.allLevels")}</SelectItem>
          {levels.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Combobox value={fieldId} onValueChange={setFieldId} options={fields.map((f) => ({ value: f.id, label: f.name }))} placeholder={t("filters.allFields")} />
      <Input value={lang} onChange={(e) => setLang(e.target.value)} placeholder={t("dialogs.program.languagePlaceholder")} aria-label={t("dialogs.program.languageLabel")} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending || name.trim().length < 2}>{t("dialogs.program.confirm")}</Button>
      </DialogFooter>
    </form>
  );
}

export function AddProgramDialog({
  open, universityId, levels, fields, onOpenChange,
}: {
  open: boolean; universityId: string; levels: UniversityLevelOption[]; fields: UniversityFieldOption[]; onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(v: { name: string; levelId: string; studyFieldId: string; teachingLanguage: string }) {
    if (v.name.trim().length < 2) return;
    setPending(true);
    const res = await addUniversityProgramAction({ universityId, ...v, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    onOpenChange(false);
    toast({ title: t("toasts.programAddedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.program.title")}</DialogTitle>
          <DialogDescription>{t("dialogs.program.description")}</DialogDescription>
        </DialogHeader>
        <AddProgramFormFields levels={levels} fields={fields} pending={pending} onCancel={() => onOpenChange(false)} onSubmit={(v) => void handleSubmit(v)} />
      </DialogContent>
    </Dialog>
  );
}
