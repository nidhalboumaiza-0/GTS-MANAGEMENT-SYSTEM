"use client";

import * as React from "react";
import { Copy, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUPPORTED_CURRENCIES } from "../currency";
import type { StudentApplicationsBundle, SupportedCurrency } from "../types";
import { ApplicationPreviewCard } from "./application-preview-card";
import { ApplicationDocumentsCheckboxGrid } from "./edit-application-docs-dialog";
import { InlineCreateProgramDialog } from "./inline-program-dialog";
import { InlineCreateUniversityDialog } from "./inline-university-dialog";
import { CascadeFiltersRow, ProgramPlatformRow, TargetTypeToggle } from "./new-application-step-fields";
import { TrainingCentreWarnings } from "./training-centre-warnings";
import { useNewApplicationForm } from "./use-new-application-form";

function FormStepSection({ step, title, description, children }: { step: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-3.5 sm:p-4">
      <div className="flex items-start gap-2.5 border-b border-border pb-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-xs font-semibold tabular-nums text-primary">{step}</span>
        <div className="min-w-0"><h3 className="text-sm font-semibold text-foreground">{title}</h3><p className="text-xs text-muted-foreground">{description}</p></div>
      </div>
      {children}
    </section>
  );
}

function DocumentsChecklistSection(p: {
  documentOptions: StudentApplicationsBundle["documentOptions"]; selectedIds: string[]; hasPreviousApplication: boolean;
  onToggle: (id: string) => void; onCopyPrevious: () => void;
}) {
  const t = useTranslations("applications");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{t("fields.documentsSent", { count: p.selectedIds.length })}</span>
        {p.hasPreviousApplication ? <Button type="button" variant="outline" size="sm" onClick={p.onCopyPrevious}><Copy className="size-3.5" aria-hidden="true" /><span>{t("actions.sameAsPrevious")}</span></Button> : null}
      </div>
      <ApplicationDocumentsCheckboxGrid documentOptions={p.documentOptions} selectedIds={p.selectedIds} onToggle={p.onToggle} />
    </div>
  );
}

function DateAndFeeRow({ form }: { form: ReturnType<typeof useNewApplicationForm> }) {
  const t = useTranslations("applications");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField id="app-date" label={t("fields.appliedOn")}><DatePicker id="app-date" value={form.appliedOn} onValueChange={form.setAppliedOn} clearable={false} /></FormField>
      <div className="space-y-2 rounded-control border border-border bg-muted/20 p-3">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
          <input type="checkbox" checked={form.isFree} onChange={(e) => form.setIsFree(e.target.checked)} className="size-4 accent-primary" /><span>{t("fields.isFree")}</span>
        </label>
        {!form.isFree ? (
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label={t("fields.expectedFee")} dir="ltr" value={form.amountText} onChange={(e) => form.setAmountText(e.target.value)} placeholder="50.00" />
            <Select value={form.currency} onValueChange={(v) => form.setCurrency(v as SupportedCurrency)}><SelectTrigger aria-label={t("fields.currency")}><SelectValue placeholder={t("fields.currency")} /></SelectTrigger><SelectContent>{SUPPORTED_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function InstitutionPicker({ form, isCentre, onOpenInline }: { form: ReturnType<typeof useNewApplicationForm>; isCentre: boolean; onOpenInline: () => void }) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const univOptions = form.filteredUniversities.map((u) => ({ value: u.id, label: u.city ? `${u.name} (${u.city})` : u.name }));
  const ph = form.loadingCountry ? tCommon("loading") : t(isCentre ? "trainingCentre.selectCentre" : "form.selectUniversity", { count: univOptions.length });
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="app-university" className="text-sm font-medium text-foreground">{t(isCentre ? "trainingCentre.centreLabel" : "fields.university")}</label>
        <Button type="button" variant="ghost" size="sm" onClick={onOpenInline}><Plus className="size-3.5" aria-hidden="true" /><span>{t(isCentre ? "trainingCentre.createCentreInline" : "actions.createUniversityInline")}</span></Button>
      </div>
      <Combobox id="app-university" value={form.universityId} onValueChange={form.handleUniversityChange} options={univOptions} disabled={form.loadingCountry} placeholder={ph} searchPlaceholder={t(isCentre ? "trainingCentre.searchCentre" : "form.searchUniversity")} emptyText={t(isCentre ? "trainingCentre.noMatchingCentre" : "form.noMatchingUniversity")} />
    </div>
  );
}

function NewApplicationFormBody(p: {
  onClose: () => void; studentId: string; studentCountryId: string; studentLevelId: string;
  studentStudyPath?: "university" | "training_center" | "both"; studentDesiredFieldId: string | null;
  bundle: StudentApplicationsBundle; preselectedUniversityId?: string | null;
}) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const [inlineDialog, setInlineDialog] = React.useState<"university" | "program" | null>(null);
  const form = useNewApplicationForm(p);
  const isCentre = form.targetType === "training_center";
  const toggleDoc = (id: string) => form.setDocumentTypeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <>
      <form onSubmit={(e) => void form.handleSubmit(e)} className="mt-3 flex min-h-0 flex-1 flex-col">
        <div className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1 pb-4">
          <FormStepSection step={1} title={t("form.steps.step1Title")} description={t("form.steps.step1Desc")}>
            {p.studentStudyPath === "both" ? <TargetTypeToggle value={form.targetType} onChange={(next) => void form.handleTargetTypeChange(next)} /> : null}
            <CascadeFiltersRow bundle={p.bundle} targetType={form.targetType} countryId={form.countryId} levelId={form.levelId} studyFieldId={form.studyFieldId} onCountryChange={(v) => void form.handleCountryChange(v)} onLevelChange={form.handleLevelChange} onStudyFieldChange={form.handleStudyFieldChange} />
            <InstitutionPicker form={form} isCentre={isCentre} onOpenInline={() => setInlineDialog("university")} />
            {!isCentre ? <ApplicationPreviewCard university={form.selectedUniversity} levelCode={form.selectedLevelCode} /> : null}
            <TrainingCentreWarnings centre={form.selectedUniversity} program={form.selectedProgram} acknowledged={form.acknowledgedVisaRisk} onAcknowledgeChange={form.setAcknowledgedVisaRisk} />
          </FormStepSection>
          <FormStepSection step={2} title={t("form.steps.step2Title")} description={t("form.steps.step2Desc")}>
            <ProgramPlatformRow form={form} bundle={p.bundle} onOpenProgram={() => setInlineDialog("program")} />
            <DateAndFeeRow form={form} />
          </FormStepSection>
          <FormStepSection step={3} title={t("form.steps.step3Title")} description={t("form.steps.step3Desc")}>
            <DocumentsChecklistSection documentOptions={p.bundle.documentOptions} selectedIds={form.documentTypeIds} hasPreviousApplication={p.bundle.applications.length > 0} onToggle={toggleDoc} onCopyPrevious={form.copyFromPreviousApplication} />
            <FormField id="app-note" label={t("fields.note")}><Input id="app-note" value={form.note} onChange={(e) => form.setNote(e.target.value)} placeholder={t("form.notePlaceholder")} /></FormField>
          </FormStepSection>
        </div>
        <DialogFooter className="shrink-0 border-t border-border bg-surface pt-3.5">
          <Button type="button" variant="outline" onClick={p.onClose}>{tCommon("cancel")}</Button>
          <Button type="submit" disabled={form.submitting || !form.universityId || form.visaRiskBlocked}>{form.submitting ? tCommon("loading") : t("form.submit")}</Button>
        </DialogFooter>
      </form>
      <InlineCreateUniversityDialog open={inlineDialog === "university"} onOpenChange={(o) => setInlineDialog(o ? "university" : null)} countries={p.bundle.countries} defaultCountryId={form.countryId} defaultLevelId={form.levelId} defaultStudyFieldId={form.studyFieldId} defaultKind={isCentre ? "training_center" : "university"} onCreated={form.handleInlineUniversityCreated} />
      {form.universityId ? <InlineCreateProgramDialog open={inlineDialog === "program"} onOpenChange={(o) => setInlineDialog(o ? "program" : null)} universityId={form.universityId} levels={p.bundle.levels} studyFields={p.bundle.studyFields} defaultLevelId={form.levelId} defaultStudyFieldId={form.studyFieldId} defaultCountryCode={form.selectedCountryCode} onCreated={form.handleInlineProgramCreated} /> : null}
    </>
  );
}

export function NewApplicationDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void; studentId: string;
  studentCountryId: string; studentLevelId: string; studentStudyPath?: "university" | "training_center" | "both";
  studentDesiredFieldId: string | null; bundle: StudentApplicationsBundle; preselectedUniversityId?: string | null;
}) {
  const t = useTranslations("applications.form");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="flex max-h-dvh flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("title")}</DialogTitle><DialogDescription>{t("description")}</DialogDescription></DialogHeader>
        {props.open ? <NewApplicationFormBody key={`${props.studentId}-${props.preselectedUniversityId ?? "none"}`} onClose={() => props.onOpenChange(false)} studentId={props.studentId} studentCountryId={props.studentCountryId} studentLevelId={props.studentLevelId} studentStudyPath={props.studentStudyPath} studentDesiredFieldId={props.studentDesiredFieldId} bundle={props.bundle} preselectedUniversityId={props.preselectedUniversityId} /> : null}
      </DialogContent>
    </Dialog>
  );
}
