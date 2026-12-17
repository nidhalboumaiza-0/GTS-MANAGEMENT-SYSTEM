"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { GraduationCap, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  SidebarCountriesList,
  type SidebarCountryLink,
} from "./sidebar-countries-list";
import { SidebarNavList, type NavItem } from "./sidebar-nav-list";

function MobileDrawerHeader({
  appName,
  closeLabel,
}: {
  appName: string;
  closeLabel: string;
}) {
  return (
    <div className="flex h-header items-center justify-between gap-2 border-b border-sidebar-border px-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
          <GraduationCap className="size-5" aria-hidden="true" />
        </div>
        <DialogPrimitive.Title className="text-base font-semibold text-sidebar-foreground">
          {appName}
        </DialogPrimitive.Title>
      </div>
      <DialogPrimitive.Close asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={closeLabel}>
          <X className="size-5" aria-hidden="true" />
        </Button>
      </DialogPrimitive.Close>
    </div>
  );
}

export function MobileNavDrawer({
  open,
  onOpenChange,
  items,
  countryLinks,
  pathname,
  sidebarFooter,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  countryLinks?: SidebarCountryLink[];
  pathname: string;
  sidebarFooter?: React.ReactNode;
}) {
  const t = useTranslations("shell");

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-overlay bg-scrim lg:hidden" />
        <DialogPrimitive.Content
          aria-label={t("navigation")}
          className="fixed inset-y-0 start-0 z-modal flex w-sidebar max-w-full flex-col border-e border-sidebar-border bg-sidebar text-start text-sidebar-foreground shadow-lg outline-none lg:hidden"
        >
          <MobileDrawerHeader appName={t("appName")} closeLabel={t("closeMenu")} />
          <nav className="flex-1 overflow-y-auto p-3">
            <SidebarNavList
              items={items}
              pathname={pathname}
              onNavigate={() => onOpenChange(false)}
            />
            <SidebarCountriesList
              countries={countryLinks}
              pathname={pathname}
              onNavigate={() => onOpenChange(false)}
            />
          </nav>
          {sidebarFooter ? (
            <div className="border-t border-sidebar-border p-3">{sidebarFooter}</div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
