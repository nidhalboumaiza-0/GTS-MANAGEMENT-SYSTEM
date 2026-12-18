"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { OnePerYearTypeOption } from "../types";

function AddYearFormFields(p: {
  types: OnePerYearTypeOption[];
  typeId: string;
  yearLabel: string;
  pending: boolean;
  onTypeChange: (v: string) => void;
  onYearChange: (v: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useTranslations("documents");
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="yearly-doc-type" className="text-sm font-medium text-foreground">{t("dialogs.addYear.typeLabel")}</label>
        <Select value={p.typeId} onValueChange={p.onTypeChange}>
          <SelectTrigger id="yearly-doc-type"><SelectValue placeholder={t("dialogs.addYear.typePlaceholder")} /></SelectTrigger>
          <SelectContent>
            {p.types.map((dt) => <SelectItem key={dt.id} value={dt.id}>{dt.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="yearly-doc-year" className="text-sm font-medium text-foreground">{t("dialogs.addYear.yearLabel")}</label>
        <Input id="yearly-doc-year" value={p.yearLabel} onChange={(e) => p.onYearChange(e.target.value)} placeholder={t("dialogs.addYear.yearPlaceholder")} maxLength={40} required />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={p.onCancel}>{t("actions.cancel")}</Button>
        <Button type="submit" disabled={p.pending || !p.typeId || !p.yearLabel.trim()}>
          <Plus className="size-4" aria-hidden="true" /><span>{t("actions.addYear")}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AddYearDialog({
  open,
  types,
  pending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  types: OnePerYearTypeOption[];
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (documentTypeId: string, yearLabel: string) => void;
}) {
  const t = useTranslations("documents");
  const [selectedTypeId, setSelectedTypeId] = React.useState(types[0]?.id ?? "");
  const [yearLabel, setYearLabel] = React.useState("");
  const typeId = selectedTypeId || types[0]?.id || "";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!typeId || !yearLabel.trim()) return;
    onConfirm(typeId, yearLabel.trim());
    setYearLabel("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.addYear.title")}</DialogTitle>
          <DialogDescription>{t("dialogs.addYear.description")}</DialogDescription>
        </DialogHeader>
        <AddYearFormFields
          types={types}
          typeId={typeId}
          yearLabel={yearLabel}
          pending={pending}
          onTypeChange={setSelectedTypeId}
          onYearChange={setYearLabel}
          onCancel={() => onOpenChange(false)}
          onSubmit={handleSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}
