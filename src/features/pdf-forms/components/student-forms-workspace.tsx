"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, Download, Eye, FileUp, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveStudentIdentityAction } from "../actions";
import { IDENTITY_SAVEABLE_KEYS, normalizePdfDateInput, PDF_DATE_KEYS } from "../data-keys";
import type { MappingStatus, PdfFormFieldBox, PdfFormTemplateSummary, StudentIdentityRecord } from "../types";
import { FormsPreviewPanel, type FormsPreviewState } from "./forms-preview-panel";
import { PdfMappingEditor } from "./pdf-mapping-editor";
import { SavedFormsListCard, type SavedFormRow } from "./saved-forms-list-card";

const STATUS_TONE: Record<MappingStatus, "success" | "warning" | "danger" | "neutral"> = {
  ready: "success", to_check: "warning", failed: "danger", pending: "neutral",
};

function TemplatePickerCard(p: { templates: PdfFormTemplateSummary[]; selectedTplId: string; uploadName: string; uploading: boolean; applications: Array<{ id: string; status: string; label: string }>; selectedAppId: string; onSelectTpl: (id: string) => void; onUploadName: (v: string) => void; onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void; onSelectApp: (id: string) => void }) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("step1Title")}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField id="pdf-tpl-select" label={t("chooseTemplate")}><select id="pdf-tpl-select" value={p.selectedTplId} onChange={(e) => p.onSelectTpl(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("chooseTemplatePlaceholder")}</option>{p.templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name} ({tpl.formType} · {tpl.pageCount}p)</option>)}</select></FormField>
        <div className="space-y-2">
          <FormField id="pdf-tpl-name" label={t("uploadNewLabel")}><Input id="pdf-tpl-name" value={p.uploadName} onChange={(e) => p.onUploadName(e.target.value)} placeholder={t("uploadNamePh")} /></FormField>
          <p className="text-xs text-muted-foreground">{t("blankFormOnlyHint")}</p>
          <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"><FileUp className="size-4" aria-hidden="true" /><span>{p.uploading ? t("uploading") : t("uploadPdfButton")}</span><input type="file" accept="application/pdf" className="hidden" disabled={p.uploading} onChange={p.onUpload} /></label>
        </div>
        {p.applications.length > 0 ? <FormField id="pdf-app-select" label={t("chooseApplication")}><select id="pdf-app-select" value={p.selectedAppId} onChange={(e) => p.onSelectApp(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("noApplication")}</option>{p.applications.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></FormField> : null}
      </CardContent>
    </Card>
  );
}

function buildIdentityPatchFromSelected(overrides: Record<string, string>, saveKeys: Record<string, boolean>) {
  const patch: Record<string, string> = {};
  for (const [k, checked] of Object.entries(saveKeys)) {
    if (!checked || !IDENTITY_SAVEABLE_KEYS.has(k)) continue;
    const raw = overrides[k]?.trim(); if (!raw) continue;
    const val = PDF_DATE_KEYS.has(k) ? normalizePdfDateInput(raw) : raw;
    if (val) patch[k.replace("identity.", "").replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = val;
  }
  return patch;
}

function makeTemplateSummary(data: { template: { id: string; name: string; file_hash: string; form_type: "fillable" | "flat"; page_count: number; mapping?: PdfFormFieldBox[]; mapping_status?: MappingStatus; mapping_error?: string | null; mapping_edited_by_human?: boolean } }, countryId: string, size: number): PdfFormTemplateSummary {
  return { id: data.template.id, name: data.template.name, countryId, countryCode: null, storagePath: "", fileHash: data.template.file_hash, formType: data.template.form_type, pageCount: data.template.page_count, fileSize: size, mapping: data.template.mapping ?? [], mappingStatus: data.template.mapping_status ?? "pending", mappingError: data.template.mapping_error ?? null, mappingEditedByHuman: Boolean(data.template.mapping_edited_by_human), aiMappedAt: null, isActive: true, createdAt: new Date().toISOString() };
}

function SelectedTemplateHeader(p: { tpl: PdfFormTemplateSummary; showEditor: boolean; filling: boolean; canEdit: boolean; onToggleEditor: () => void; onFill: (m: "preview" | "download" | "save") => void }) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2"><CardTitle className="text-base">{p.tpl.name}</CardTitle><Badge tone={STATUS_TONE[p.tpl.mappingStatus]}>{t(`mappingStatus.${p.tpl.mappingStatus}`)}</Badge></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={p.onToggleEditor}>{t(p.showEditor ? "hideEditor" : "editMapping")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={p.filling} onClick={() => p.onFill("preview")}><Eye className="size-3.5" aria-hidden="true" /><span>{t("previewButton")}</span></Button>
        <Button type="button" size="sm" variant="outline" disabled={p.filling} onClick={() => p.onFill("download")}><Download className="size-3.5" aria-hidden="true" /><span>{t("downloadButton")}</span></Button>
        {p.canEdit ? <Button type="button" size="sm" disabled={p.filling} onClick={() => p.onFill("save")}><Save className="size-3.5" aria-hidden="true" /><span>{t("saveToFileButton")}</span></Button> : null}
      </div>
    </CardHeader>
  );
}

async function uploadBlankTemplate(file: File, name: string, countryId: string) {
  const fd = new FormData(); fd.append("file", file); fd.append("name", name.trim() || file.name.replace(/\.pdf$/i, ""));
  if (countryId) fd.append("countryId", countryId);
  const res = await fetch("/api/pdf-forms/upload", { method: "POST", body: fd });
  return { ok: res.ok, data: await res.json() };
}

async function downloadPdfBlob(res: Response, name: string) {
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a"); a.href = url; a.download = `${name}.pdf`; a.click(); URL.revokeObjectURL(url);
}

function TemplateWorkspaceCard(p: { tpl: PdfFormTemplateSummary; showEditor: boolean; filling: boolean; canEdit: boolean; overrides: Record<string, string>; saveKeys: Record<string, boolean>; preview: FormsPreviewState | null; onToggleEditor: () => void; onFill: (m: "preview" | "download" | "save") => void; onSaved: (next: PdfFormFieldBox[], status?: MappingStatus, err?: string | null) => void; onOverride: (k: string, v: string) => void; onToggleSaveKey: (k: string, v: boolean) => void }) {
  return (
    <Card>
      <SelectedTemplateHeader tpl={p.tpl} showEditor={p.showEditor} filling={p.filling} canEdit={p.canEdit} onToggleEditor={p.onToggleEditor} onFill={p.onFill} />
      <CardContent className="space-y-4">
        {p.tpl.mappingError ? <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-3 text-xs text-danger-fg">{p.tpl.mappingError}</div> : null}
        {p.showEditor ? <PdfMappingEditor templateId={p.tpl.id} pageCount={p.tpl.pageCount} initialMapping={p.tpl.mapping} onSaved={p.onSaved} /> : null}
        {p.preview ? <FormsPreviewPanel preview={p.preview} canEdit={p.canEdit} overrides={p.overrides} saveKeys={p.saveKeys} onOverride={p.onOverride} onToggleSaveKey={p.onToggleSaveKey} /> : null}
      </CardContent>
    </Card>
  );
}

export function StudentFormsWorkspace(p: { student: { id: string; fullName: string; countryId: string }; canEdit: boolean; identity: StudentIdentityRecord | null; templates: PdfFormTemplateSummary[]; savedForms: SavedFormRow[]; applications: Array<{ id: string; status: string; label: string }>; initialTemplateId?: string | null }) {
  const t = useTranslations("pdfForms.workspace");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [templates, setTemplates] = React.useState(p.templates);
  const initialTpl = p.initialTemplateId && p.templates.some((tpl) => tpl.id === p.initialTemplateId) ? p.initialTemplateId : (p.templates[0]?.id ?? "");
  const [selectedTplId, setSelectedTplId] = React.useState(initialTpl);
  const [selectedAppId, setSelectedAppId] = React.useState(p.applications[0]?.id ?? "");
  const [uploadName, setUploadName] = React.useState("");
  const [busy, setBusy] = React.useState<"upload" | "fill" | null>(null);
  const [showEditor, setShowEditor] = React.useState(false);
  const [overrides, setOverrides] = React.useState<Record<string, string>>({});
  const [saveKeys, setSaveKeys] = React.useState<Record<string, boolean>>({});
  const [preview, setPreview] = React.useState<FormsPreviewState | null>(null);
  const [prefillWarning, setPrefillWarning] = React.useState(false);
  const selectedTpl = templates.find((tpl) => tpl.id === selectedTplId) ?? null;

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy("upload"); setPrefillWarning(false);
    const { ok, data } = await uploadBlankTemplate(file, uploadName, p.student.countryId);
    setBusy(null); e.target.value = "";
    if (!ok) return toast({ title: t(`uploadErrors.${data.errorKey ?? "uploadFailed"}`), tone: "danger" });
    if (data.looksPrefilled) setPrefillWarning(true);
    toast({ title: data.presetRecognised ? t("officialFormRecognised") : t(data.reused ? "reusedTemplateToast" : "uploadedTemplateToast"), tone: "success" }); setUploadName(""); router.refresh();
    const tpl = makeTemplateSummary(data, p.student.countryId, file.size);
    setTemplates((prev) => (prev.some((x) => x.id === tpl.id) ? prev : [tpl, ...prev])); setSelectedTplId(tpl.id);
  }

  async function runFill(mode: "preview" | "download" | "save") {
    if (!selectedTpl) return;
    setBusy("fill");
    const idPatch = p.canEdit ? buildIdentityPatchFromSelected(overrides, saveKeys) : {};
    if (Object.keys(idPatch).length > 0 && (await saveStudentIdentityAction({ studentId: p.student.id, ...idPatch, locale })).errorKey) { setBusy(null); return toast({ title: t("identitySaveError"), tone: "danger" }); }
    const res = await fetch("/api/pdf-forms/fill", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId: p.student.id, templateId: selectedTpl.id, applicationId: selectedAppId || null, overrides, mode }) });
    setBusy(null);
    if (!res.ok) return toast({ title: t("fillError"), tone: "danger" });
    if (mode === "download") return downloadPdfBlob(res, selectedTpl.name);
    setPreview(await res.json());
    if (mode === "save") { toast({ title: t("savedToFileToast"), tone: "success" }); router.refresh(); }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1"><Button asChild variant="ghost" size="sm"><Link href={`/students/${p.student.id}`}><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("backToStudent")}</span></Link></Button><h1 className="text-xl font-semibold text-foreground">{t("title", { name: p.student.fullName })}</h1></div>
      {prefillWarning ? <div role="alert" className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{t("prefilledWarningBanner")}</span></div> : null}
      <TemplatePickerCard templates={templates} selectedTplId={selectedTplId} uploadName={uploadName} uploading={busy === "upload"} applications={p.applications} selectedAppId={selectedAppId} onSelectTpl={(id) => { setSelectedTplId(id); setPreview(null); }} onUploadName={setUploadName} onUpload={handleUpload} onSelectApp={setSelectedAppId} />
      {selectedTpl ? <TemplateWorkspaceCard tpl={selectedTpl} showEditor={showEditor} filling={busy === "fill"} canEdit={p.canEdit} overrides={overrides} saveKeys={saveKeys} preview={preview} onToggleEditor={() => setShowEditor((v) => !v)} onFill={runFill} onSaved={(next, status, err) => setTemplates((prev) => prev.map((x) => (x.id === selectedTpl.id ? { ...x, mapping: next, mappingStatus: status ?? x.mappingStatus, mappingError: err !== undefined ? err : x.mappingError } : x)))} onOverride={(k, v) => setOverrides((prev) => ({ ...prev, [k]: v }))} onToggleSaveKey={(k, v) => setSaveKeys((prev) => ({ ...prev, [k]: v }))} /> : null}
      <SavedFormsListCard canEdit={p.canEdit} savedForms={p.savedForms} locale={locale} onDeleted={() => router.refresh()} />
    </div>
  );
}
