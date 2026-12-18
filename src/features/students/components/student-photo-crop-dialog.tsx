"use client";

import * as React from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Check, ZoomIn } from "lucide-react";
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
import { renderCroppedPhotoWebp } from "../photo-crop";

function CropZoomSlider({ zoom, onZoomChange, label }: { zoom: number; onZoomChange: (v: number) => void; label: string }) {
  return (
    <label className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
      <ZoomIn className="size-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
      <input
        type="range"
        min={1}
        max={3}
        step={0.05}
        value={zoom}
        aria-label={label}
        onChange={(e) => onZoomChange(Number(e.target.value))}
        className="h-2 w-full accent-primary"
      />
    </label>
  );
}

function CropperBody(p: {
  imageSrc: string | null;
  saving: boolean;
  onCancel: () => void;
  onConfirmCrop: (croppedFile: File) => Promise<void> | void;
}) {
  const t = useTranslations("students.photo");
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = React.useState<Area | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSave() {
    if (!p.imageSrc || !croppedAreaPixels) return;
    setError(null);
    try {
      await p.onConfirmCrop(await renderCroppedPhotoWebp(p.imageSrc, croppedAreaPixels));
    } catch {
      setError(t("cropFailed"));
    }
  }

  return (
    <>
      <div className="space-y-4">
        <div className="relative h-72 w-full overflow-hidden rounded-card border border-border bg-surface-muted">
          {p.imageSrc ? (
            <Cropper image={p.imageSrc} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_a, px) => setCroppedAreaPixels(px)} />
          ) : null}
        </div>
        <CropZoomSlider zoom={zoom} onZoomChange={setZoom} label={t("zoomLabel")} />
        {error ? <p role="alert" className="text-xs font-medium text-danger-fg">{error}</p> : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={p.saving} onClick={p.onCancel}>{t("cancel")}</Button>
        <Button type="button" disabled={p.saving || !croppedAreaPixels} onClick={() => void handleSave()}>
          <Check className="size-4" aria-hidden="true" />
          <span>{p.saving ? t("saving") : t("save")}</span>
        </Button>
      </DialogFooter>
    </>
  );
}

export function StudentPhotoCropDialog({
  open,
  imageSrc,
  saving,
  onOpenChange,
  onConfirmCrop,
}: {
  open: boolean;
  imageSrc: string | null;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmCrop: (croppedFile: File) => Promise<void> | void;
}) {
  const t = useTranslations("students.photo");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("cropTitle")}</DialogTitle>
          <DialogDescription>{t("cropDescription")}</DialogDescription>
        </DialogHeader>
        <CropperBody key={imageSrc ?? "empty"} imageSrc={imageSrc} saving={saving} onCancel={() => onOpenChange(false)} onConfirmCrop={onConfirmCrop} />
      </DialogContent>
    </Dialog>
  );
}
