"use client";

import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  MinusCircle,
  Pencil,
  Power,
  PowerOff,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ConfigActiveBadge({ isActive }: { isActive: boolean }) {
  const t = useTranslations("config");
  return (
    <Badge tone={isActive ? "success" : "info"}>
      {isActive ? (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      ) : (
        <MinusCircle className="size-3.5" aria-hidden="true" />
      )}
      <span>{isActive ? t("statuses.active") : t("statuses.inactive")}</span>
    </Badge>
  );
}

function ConfigOrderButtons({
  itemName,
  isFirst,
  isLast,
  busy,
  onMoveUp,
  onMoveDown,
}: {
  itemName: string;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const t = useTranslations("config");
  return (
    <>
      <Button type="button" variant="ghost" size="icon" disabled={isFirst || busy} aria-label={t("actions.moveUpLabel", { name: itemName })} onClick={onMoveUp}>
        <ArrowUp className="size-4" aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" disabled={isLast || busy} aria-label={t("actions.moveDownLabel", { name: itemName })} onClick={onMoveDown}>
        <ArrowDown className="size-4" aria-hidden="true" />
      </Button>
    </>
  );
}

export function ConfigRowActions(p: {
  itemName: string;
  isActive: boolean;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
}) {
  const t = useTranslations("config");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ConfigOrderButtons itemName={p.itemName} isFirst={p.isFirst} isLast={p.isLast} busy={p.busy} onMoveUp={p.onMoveUp} onMoveDown={p.onMoveDown} />
      <Button type="button" variant="ghost" size="sm" disabled={p.busy} aria-label={t("actions.editLabel", { name: p.itemName })} onClick={p.onEdit}>
        <Pencil className="size-3.5" aria-hidden="true" />
        <span>{t("actions.edit")}</span>
      </Button>
      <Button
        type="button"
        variant={p.isActive ? "outline" : "secondary"}
        size="sm"
        disabled={p.busy}
        aria-label={t(p.isActive ? "actions.deactivateLabel" : "actions.activateLabel", { name: p.itemName })}
        onClick={p.onToggleActive}
      >
        {p.isActive ? <PowerOff className="size-3.5" aria-hidden="true" /> : <Power className="size-3.5" aria-hidden="true" />}
        <span>{t(p.isActive ? "actions.deactivate" : "actions.activate")}</span>
      </Button>
    </div>
  );
}
