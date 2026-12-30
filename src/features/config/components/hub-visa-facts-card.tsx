"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveVisaGuideFactsAction } from "../requirements-hub-actions";
import type { HubVisaTypeItem } from "../requirements-hub-types";

const TEXT_FIELDS = ["visaFee", "otherFees", "processingTime", "whereToApply", "financialRequirement", "howToApply", "afterArrival", "notes", "source"] as const;
type FactsDraft = Record<(typeof TEXT_FIELDS)[number], string> & { sourceUrlsText: string };

function buildFactsDraft(v: HubVisaTypeItem): FactsDraft {
  return {
    visaFee: v.visaFee ?? "", otherFees: v.otherFees ?? "", processingTime: v.processingTime ?? "",
    whereToApply: v.whereToApply ?? "", financialRequirement: v.financialRequirement ?? "",
    howToApply: v.howToApply ?? "", afterArrival: v.afterArrival ?? "", notes: v.notes ?? "",
    source: v.source ?? "", sourceUrlsText: v.sourceUrls.join("\n"),
  };
}

function FactsFields({ draft, onChange }: { draft: FactsDraft; onChange: (patch: Partial<FactsDraft>) => void }) {
  const t = useTranslations("config.hub.visaFacts");
  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {TEXT_FIELDS.map((field) => (
          <FormField key={field} id={`vf-${field}`} label={t(`fields.${field}`)}>
            <Input id={`vf-${field}`} value={draft[field]} onChange={(e) => onChange({ [field]: e.target.value })} placeholder={t(`placeholders.${field}`)} />
          </FormField>
        ))}
      </div>
      <FormField id="vf-source-urls" label={t("fields.sourceUrls")}>
        <textarea id="vf-source-urls" rows={2} dir="ltr" value={draft.sourceUrlsText} onChange={(e) => onChange({ sourceUrlsText: e.target.value })} placeholder={t("placeholders.sourceUrls")} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </FormField>
    </>
  );
}

export function HubVisaFactsCard({ visa }: { visa: HubVisaTypeItem }) {
  const t = useTranslations("config.hub.visaFacts");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<FactsDraft>(() => buildFactsDraft(visa));
  const [saving, setSaving] = React.useState(false);

  async function handleSave() {
    setSaving(true);
    const res = await saveVisaGuideFactsAction({
      visaTypeId: visa.id, visaFee: draft.visaFee.trim() || null, otherFees: draft.otherFees.trim() || null,
      processingTime: draft.processingTime.trim() || null, financialRequirement: draft.financialRequirement.trim() || null,
      whereToApply: draft.whereToApply.trim() || null, howToApply: draft.howToApply.trim() || null,
      afterArrival: draft.afterArrival.trim() || null, notes: draft.notes.trim() || null, source: draft.source.trim() || null,
      sourceUrls: draft.sourceUrlsText.split(/\r?\n/).map((u) => u.trim()).filter(Boolean), locale,
    });
    setSaving(false);
    if (!res.ok) return toast({ title: t("error"), tone: "danger" });
    toast({ title: t("saved"), tone: "success" });
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
        <CardTitle className="text-base">{t("title")}</CardTitle>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen((v) => !v)}>{open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}<span>{t(open ? "hide" : "edit")}</span></Button>
      </CardHeader>
      {open ? (
        <CardContent className="space-y-3 border-t border-border pt-4">
          <FactsFields draft={draft} onChange={(patch) => setDraft((p) => ({ ...p, ...patch }))} />
          <div className="flex justify-end"><Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}><Save className="size-3.5" aria-hidden="true" /><span>{saving ? t("saving") : t("save")}</span></Button></div>
        </CardContent>
      ) : null}
    </Card>
  );
}
