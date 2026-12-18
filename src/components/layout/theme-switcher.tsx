"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Check, ChevronDown, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { THEME_MODES, type ThemeMode } from "@/lib/theme/constants";
import { cn } from "@/lib/utils";
import { useTheme } from "./theme-provider";

const MODE_ICONS: Record<ThemeMode, LucideIcon> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

function ThemeMenuItem({
  mode,
  label,
  isActive,
  onSelect,
}: {
  mode: ThemeMode;
  label: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  const Icon = MODE_ICONS[mode];
  return (
    <li role="none">
      <button
        type="button"
        role="menuitemradio"
        aria-checked={isActive}
        onClick={onSelect}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-start text-sm transition-colors duration-fast",
          isActive ? "bg-muted font-medium text-foreground" : "text-foreground hover:bg-muted/60",
        )}
      >
        <span className="inline-flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>{label}</span>
        </span>
        {isActive ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : null}
      </button>
    </li>
  );
}

function SegmentedThemeSwitch({ className }: { className?: string }) {
  const { mode, setMode } = useTheme();
  const t = useTranslations("themeSwitcher");

  return (
    <div role="radiogroup" aria-label={t("label")} className={cn("grid grid-cols-3 gap-1 rounded-control border border-border bg-muted p-1", className)}>
      {THEME_MODES.map((m) => {
        const Icon = MODE_ICONS[m];
        const active = m === mode;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t(`modes.${m}`)}
            onClick={() => setMode(m)}
            className={cn(
              "flex min-h-control-sm items-center justify-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium transition-colors duration-fast",
              active ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t(`modes.${m}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeSwitcher({
  variant = "menu",
  className,
}: {
  variant?: "menu" | "segmented";
  className?: string;
}) {
  const { mode, setMode } = useTheme();
  const t = useTranslations("themeSwitcher");
  const [open, setOpen] = React.useState(false);

  if (variant === "segmented") {
    return <SegmentedThemeSwitch className={className} />;
  }

  const ActiveIcon = MODE_ICONS[mode];

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${t("label")}: ${t(`modes.${mode}`)}`}
          className={cn("h-control-md gap-1.5 px-2.5", className)}
        >
          <ActiveIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="hidden text-xs font-medium sm:inline">{t(`modes.${mode}`)}</span>
          <ChevronDown className="hidden size-3.5 text-muted-foreground sm:inline" aria-hidden="true" />
        </Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="end" sideOffset={6} className="z-dropdown min-w-36 rounded-card border border-border bg-surface p-1 shadow-md">
          <ul role="menu" aria-label={t("label")} className="space-y-0.5">
            {THEME_MODES.map((m) => (
              <ThemeMenuItem
                key={m}
                mode={m}
                label={t(`modes.${m}`)}
                isActive={m === mode}
                onSelect={() => {
                  setOpen(false);
                  setMode(m);
                }}
              />
            ))}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
