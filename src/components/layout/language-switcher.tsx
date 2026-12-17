"use client";

import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";

function persistLocaleCookie(locale: AppLocale) {
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=${maxAge}; samesite=lax`;
}

export function LanguageSwitcher() {
  const currentLocale = useLocale() as AppLocale;
  const t = useTranslations("languageSwitcher");
  const router = useRouter();
  const pathname = usePathname();

  function handleSelectLocale(nextLocale: AppLocale) {
    if (nextLocale === currentLocale) {
      return;
    }
    persistLocaleCookie(nextLocale);
    router.replace(pathname, { locale: nextLocale });
  }

  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center gap-2">
      <span className="hidden items-center gap-1.5 text-sm font-medium text-muted-foreground sm:inline-flex">
        <Globe className="size-4" aria-hidden="true" />
        <span>{t("label")}</span>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {routing.locales.map((locale) => {
          const isActive = locale === currentLocale;
          return (
            <Button
              key={locale}
              type="button"
              size="sm"
              variant={isActive ? "default" : "outline"}
              aria-pressed={isActive}
              onClick={() => handleSelectLocale(locale)}
            >
              {t(`locales.${locale}`)}
            </Button>
          );
        })}
      </div>
    </nav>
  );
}
