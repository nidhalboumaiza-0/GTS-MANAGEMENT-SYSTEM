"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createScholarshipFileAction } from "../actions";
import { filterScholarshipsForStudent } from "../scholarship-filter";
import type { ScholarshipCatalogItem } from "../types";

function ChosenScholarshipSummary({ chosen }: { chosen: ScholarshipCatalogItem | undefined }) {
  const t = useTranslations("visaScholarships");
  if (!chosen) return null;
  return (
    <div className="space-y-1 rounded-control border border-border bg-muted p-3 text-xs text-foreground">
      {chosen.amountText ? <p><span className="font-semibold">{t("fields.amount")}: </span>{chosen.amountText}</p> : null}
      {chosen.deadlineText ? <p><span className="font-semibold">{t("fields.deadline")}: </span>{chosen.deadlineText}</p> : null}
      {chosen.requirements.length === 0 ? <p className="text-muted-foreground">{t("scholarships.noSpecificDocs")}</p> : null}
    </div>
  );
}

function ScholarshipFormFields(p: {
  candidates: ScholarshipCatalogItem[];
  effectiveId: string;
  chosen: ScholarshipCatalogItem | undefined;
  showAllCountries: boolean;
  submitting: boolean;
  onSelectId: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useTranslations("visaScholarships");
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="scholarship-select" className="text-sm font-medium text-foreground">{t("studentScholarships.selectLabel")}</label>
        <Select value={p.effectiveId} onValueChange={p.onSelectId}>
          <SelectTrigger id="scholarship-select" data-testid="scholarship-select"><SelectValue placeholder={t("studentScholarships.noneMatching")} /></SelectTrigger>
          <SelectContent>
            {p.candidates.map((s) => <SelectItem key={s.id} value={s.id}>{s.isMesrs ? `[MESRS] ${s.name}` : s.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={p.showAllCountries} onChange={(e) => p.onToggleAll(e.target.checked)} />
        <span>{t("studentScholarships.showOtherCountries")}</span>
      </label>
      <ChosenScholarshipSummary chosen={p.chosen} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={p.onCancel}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={p.submitting || !p.effectiveId} data-testid="confirm-add-scholarship-file">
          <Plus className="size-4" aria-hidden="true" /><span>{t("studentScholarships.addButton")}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

function useCreateScholarshipState(p: {
  studentId: string; studentCountryId: string; studentLevelCode: string;
  studentDesiredFieldId: string | null; existingScholarshipIds: Set<string>;
  availableScholarships: ScholarshipCatalogItem[]; onOpenChange: (o: boolean) => void;
}) {
  const t = useTranslations("visaScholarships");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [showAllCountries, setShowAllCountries] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const candidates = React.useMemo(() => {
    const filtered = filterScholarshipsForStudent({ scholarships: p.availableScholarships, studentCountryId: p.studentCountryId, studentLevelCode: p.studentLevelCode, studentDesiredFieldId: p.studentDesiredFieldId, includeAllCountries: showAllCountries });
    return filtered.filter((s) => !p.existingScholarshipIds.has(s.id));
  }, [p.availableScholarships, p.existingScholarshipIds, showAllCountries, p.studentCountryId, p.studentDesiredFieldId, p.studentLevelCode]);

  const effectiveId = candidates.some((s) => s.id === selectedId) ? selectedId : candidates[0]?.id ?? "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveId) return;
    setSubmitting(true);
    const res = await createScholarshipFileAction({ studentId: p.studentId, scholarshipId: effectiveId, locale });
    setSubmitting(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    p.onOpenChange(false);
    toast({ title: t("toasts.scholarshipCreatedTitle"), tone: "success" });
    router.refresh();
  }

  return { candidates, effectiveId, chosen: candidates.find((s) => s.id === effectiveId), showAllCountries, setShowAllCountries, setSelectedId, submitting, handleSubmit };
}

export function AddScholarshipFileDialog(props: {
  open: boolean; studentId: string; studentCountryId: string; studentLevelCode: string;
  studentDesiredFieldId: string | null; existingScholarshipIds: Set<string>;
  availableScholarships: ScholarshipCatalogItem[]; onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("visaScholarships");
  const st = useCreateScholarshipState(props);

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("studentScholarships.dialogTitle")}</DialogTitle>
          <DialogDescription>{t("studentScholarships.dialogDescription")}</DialogDescription>
        </DialogHeader>
        <ScholarshipFormFields
          candidates={st.candidates}
          effectiveId={st.effectiveId}
          chosen={st.chosen}
          showAllCountries={st.showAllCountries}
          submitting={st.submitting}
          onSelectId={st.setSelectedId}
          onToggleAll={st.setShowAllCountries}
          onCancel={() => props.onOpenChange(false)}
          onSubmit={(e) => void st.handleSubmit(e)}
        />
      </DialogContent>
    </Dialog>
  );
}
