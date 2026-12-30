"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveUniversityLevelDocsAction } from "../level-docs-actions";
import type { UniversityDocTypeChoice, UniversityLevelDocRow } from "../level-docs-queries";

interface DraftItem {
  documentTypeId: string;
  needsTranslation: boolean;
  note: string;
}

const toDraft = (rows: UniversityLevelDocRow[]): DraftItem[] =>
  rows.map((r) => ({ documentTypeId: r.documentTypeId, needsTranslation: r.needsTranslation, note: r.note ?? "" }));

function VerifiedBanner({ rows }: { rows: UniversityLevelDocRow[] }) {
  const t = useTranslations("universities.levelDocs");
  const format = useFormatter();
  const verifiedRow = rows.find((r) => r.verifiedAt);
  if (verifiedRow?.verifiedAt) {
    const date = format.dateTime(new Date(verifiedRow.verifiedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" });
    return (
      <Badge tone="success" className="gap-1">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("verifiedOnBy", { date, name: verifiedRow.verifiedByName ?? "—" })}</span>
      </Badge>
    );
  }
  return (
    <Badge tone="warning" className="gap-1">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t("notVerified")}</span>
    </Badge>
  );
}

function ReadOnlyDocsList({ rows }: { rows: UniversityLevelDocRow[] }) {
  const t = useTranslations("universities.levelDocs");
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{t("empty")}</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.id} className="space-y-0.5 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-foreground">{r.documentName}</span>
            {r.needsTranslation ? <Badge tone="info">{t("translation")}</Badge> : null}
          </div>
          {r.note ? <p className="text-xs text-muted-foreground">{r.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function EditableDocsList({
  draft, dtMap, onChange, onRemove,
}: {
  draft: DraftItem[];
  dtMap: Map<string, string>;
  onChange: (idx: number, patch: Partial<DraftItem>) => void;
  onRemove: (idx: number) => void;
}) {
  const t = useTranslations("universities.levelDocs");
  return (
    <ul className="divide-y divide-border">
      {draft.length === 0 ? <li className="py-3 text-sm text-muted-foreground">{t("empty")}</li> : null}
      {draft.map((d, idx) => (
        <li key={d.documentTypeId} className="space-y-2 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">{dtMap.get(d.documentTypeId) ?? d.documentTypeId}</span>
            <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} className="text-danger-fg hover:bg-danger-bg" onClick={() => onRemove(idx)}>
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input value={d.note} onChange={(e) => onChange(idx, { note: e.target.value })} placeholder={t("notePlaceholder")} className="h-8 flex-1 text-xs" />
            <label className="inline-flex min-h-touch cursor-pointer items-center gap-1.5 text-xs sm:min-h-0">
              <input type="checkbox" checked={d.needsTranslation} onChange={(e) => onChange(idx, { needsTranslation: e.target.checked })} className="size-4 accent-primary" />
              <span>{t("translation")}</span>
            </label>
          </div>
        </li>
      ))}
    </ul>
  );
}

function AddDocRow({
  levelId, options, onAdd,
}: {
  levelId: string | null;
  options: UniversityDocTypeChoice[];
  onAdd: (id: string) => void;
}) {
  const t = useTranslations("universities.levelDocs");
  const [addTypeId, setAddTypeId] = React.useState("");
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
      <Combobox id={`uni-doc-${levelId ?? "all"}`} value={addTypeId} onValueChange={setAddTypeId} options={options.map((dt) => ({ value: dt.id, label: dt.name }))} placeholder={t("addPlaceholder")} searchPlaceholder={t("searchPlaceholder")} className="flex-1" />
      <Button type="button" size="sm" variant="outline" disabled={!addTypeId} onClick={() => { if (addTypeId) { onAdd(addTypeId); setAddTypeId(""); } }}>
        <Plus className="size-3.5" aria-hidden="true" />
        <span>{t("add")}</span>
      </Button>
    </div>
  );
}

export function UniversityLevelDocsEditor({
  universityId, levelId, rows, documentTypes, isAdmin,
}: {
  universityId: string; levelId: string | null; rows: UniversityLevelDocRow[];
  documentTypes: UniversityDocTypeChoice[]; isAdmin: boolean;
}) {
  const t = useTranslations("universities.levelDocs");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = React.useState<DraftItem[]>(() => toDraft(rows));
  const [saving, setSaving] = React.useState(false);
  const dtMap = new Map(documentTypes.map((d) => [d.id, d.name]));

  async function save(markVerified: boolean) {
    setSaving(true);
    const res = await saveUniversityLevelDocsAction({
      universityId, levelId, markVerified, locale,
      items: draft.map((d, i) => ({ documentTypeId: d.documentTypeId, needsTranslation: d.needsTranslation, note: d.note.trim() || null, sortOrder: i + 1 })),
    });
    setSaving(false);
    if (!res.ok) return toast({ title: t("error"), tone: "danger" });
    toast({ title: t(markVerified ? "savedVerified" : "saved"), tone: "success" });
    router.refresh();
  }

  if (!isAdmin) return <div className="space-y-3"><VerifiedBanner rows={rows} /><ReadOnlyDocsList rows={rows} /></div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <VerifiedBanner rows={rows} />
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => void save(true)}><CheckCircle2 className="size-3.5" aria-hidden="true" /><span>{t("saveVerify")}</span></Button>
          <Button type="button" size="sm" disabled={saving} onClick={() => void save(false)}><Save className="size-3.5" aria-hidden="true" /><span>{t("save")}</span></Button>
        </div>
      </div>
      <EditableDocsList draft={draft} dtMap={dtMap} onChange={(idx, patch) => setDraft((p) => p.map((it, i) => (i === idx ? { ...it, ...patch } : it)))} onRemove={(idx) => setDraft((p) => p.filter((_, i) => i !== idx))} />
      <AddDocRow levelId={levelId} options={documentTypes.filter((dt) => !draft.some((x) => x.documentTypeId === dt.id))} onAdd={(id) => setDraft((p) => [...p, { documentTypeId: id, needsTranslation: false, note: "" }])} />
    </div>
  );
}
