"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export interface SidebarCountryLink {
  code: string;
  name: string;
}

function CountriesLinksInner({
  countries,
  pathname,
  onNavigate,
}: {
  countries: SidebarCountryLink[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("shell");
  const searchParams = useSearchParams();
  const activeCode = pathname === "/students" ? (searchParams.get("country") ?? "").toLowerCase() : "";

  return (
    <div className="mt-4 border-t border-sidebar-border pt-3">
      <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("destinations")}
      </p>
      <ul className="space-y-1">
        {countries.map((c) => {
          const isActive = activeCode === c.code.toLowerCase();
          return (
            <li key={c.code}>
              <Link
                href={`/students?country=${c.code}`}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-touch items-center rounded-control px-3 py-1.5 text-sm font-medium transition-colors duration-fast sm:min-h-control",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-muted",
                )}
              >
                <CountryLabel code={c.code} name={c.name} size="sm" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SidebarCountriesList({
  countries,
  pathname,
  onNavigate,
}: {
  countries?: SidebarCountryLink[];
  pathname: string;
  onNavigate?: () => void;
}) {
  if (!countries || countries.length === 0) return null;
  return (
    <React.Suspense fallback={null}>
      <CountriesLinksInner
        countries={countries}
        pathname={pathname}
        onNavigate={onNavigate}
      />
    </React.Suspense>
  );
}
