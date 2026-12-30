"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { BRAND_COLOR_PRESETS, deriveBrandThemeTokens, normalizeHexColor } from "@/lib/branding/colors";
import { cn } from "@/lib/utils";

function PresetGrid({ safeHex, onChange }: { safeHex: string; onChange: (hex: string) => void }) {
  const t = useTranslations("branding.colors");
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {BRAND_COLOR_PRESETS.map((preset) => {
        const selected = safeHex === preset.hex;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChange(preset.hex)}
            aria-pressed={selected}
            className={cn(
              "flex min-h-touch items-center gap-2 rounded-control border px-3 py-2 text-start text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected ? "border-primary bg-primary-subtle text-foreground" : "border-border bg-surface text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
            )}
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border/50" style={{ backgroundColor: preset.hex }} aria-hidden="true">
              {selected ? <Check className="size-3 text-white" /> : null}
            </span>
            <span className="truncate">{t(preset.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function BrandColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const t = useTranslations("branding.colors");
  const safeHex = normalizeHexColor(value);
  const preview = deriveBrandThemeTokens(safeHex);

  return (
    <div className="space-y-3">
      <PresetGrid safeHex={safeHex} onChange={onChange} />
      <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface-subtle/60 p-3">
        <label htmlFor="brand-custom-color" className="text-sm font-medium text-foreground">{t("customLabel")}</label>
        <input id="brand-custom-color" type="color" value={safeHex} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded-control border border-border bg-surface p-0.5" />
        <Input dir="ltr" value={value} maxLength={7} placeholder="#1d4ed8" aria-label={t("hexPlaceholderLabel")} onChange={(e) => onChange(e.target.value)} className="w-28 font-mono text-sm" />
        <span className="ms-auto inline-flex items-center rounded-control px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: preview.lightPrimary, color: preview.lightForeground }}>
          {t("previewButton")}
        </span>
      </div>
    </div>
  );
}
