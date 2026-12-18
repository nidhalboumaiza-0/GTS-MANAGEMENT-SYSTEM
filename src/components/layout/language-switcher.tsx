"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

function persistLocaleCookie(locale: AppLocale) {
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=${maxAge}; samesite=lax`;
}

function LocaleMenuItem({
  label,
  isActive,
  onSelect,
}: {
  label: string;
  isActive: boolean;
  onSelect: () => void;
}) {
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
        <span>{label}</span>
        {isActive ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : null}
      </button>
    </li>
  );
}

export function LanguageSwitcher() {
  const currentLocale = useLocale() as AppLocale;
  const t = useTranslations("languageSwitcher");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  function handleSelectLocale(nextLocale: AppLocale) {
    setOpen(false);
    if (nextLocale === currentLocale) return;
    persistLocaleCookie(nextLocale);
    router.replace(pathname, { locale: nextLocale });
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${t("label")}: ${t(`locales.${currentLocale}`)}`}
          className="h-control-md gap-1.5 px-2.5"
        >
          <Globe className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wide">{currentLocale}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="end" sideOffset={6} className="z-dropdown min-w-36 rounded-card border border-border bg-surface p-1 shadow-md">
          <ul role="menu" aria-label={t("label")} className="space-y-0.5">
            {routing.locales.map((locale) => (
              <LocaleMenuItem
                key={locale}
                label={t(`locales.${locale}`)}
                isActive={locale === currentLocale}
                onSelect={() => handleSelectLocale(locale)}
              />
            ))}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
