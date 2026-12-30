"use client";

import { Lock, MessageCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import type { z } from "zod";
import type { portalProfileResponseSchema } from "../schemas";

type ProfileData = z.infer<typeof portalProfileResponseSchema>;

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function ProfileHeroHeader({ profile, fullName }: { profile: ProfileData; fullName: string }) {
  const locale = useLocale();
  const country = pickLocaleName(locale, profile.countryNameFr, profile.countryNameEn, profile.countryNameAr);
  const level = pickLocaleName(locale, profile.levelNameFr, profile.levelNameEn, profile.levelNameAr);
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-border bg-primary-subtle/40 px-5 py-5 sm:px-6">
      <StudentAvatar name={fullName} size="lg" className="border-primary-border" />
      <div className="min-w-0 space-y-1">
        <h2 className="truncate text-xl font-bold text-foreground">{fullName}</h2>
        {profile.nameAr ? <p dir="rtl" className="text-sm text-muted-foreground">{profile.nameAr}</p> : null}
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <CountryLabel code={profile.countryCode} name={country} size="sm" />
          <span aria-hidden="true">•</span>
          <span>{level}</span>
        </div>
      </div>
    </div>
  );
}

export function PortalProfileView({ profile }: { profile: ProfileData }) {
  const t = useTranslations("portal.profile");
  const format = useFormatter();
  const fullName = `${profile.firstName} ${profile.lastName}`;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      <Card className="overflow-hidden">
        <ProfileHeroHeader profile={profile} fullName={fullName} />
        <CardContent className="p-5 sm:p-6">
          <DetailList className="grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem label={t("email")}><span dir="ltr">{profile.email ?? "—"}</span></DetailItem>
            <DetailItem label={t("phone")}><span dir="ltr">{profile.phone ?? "—"}</span></DetailItem>
            <DetailItem label={t("address")}>{profile.address ?? "—"}</DetailItem>
            <DetailItem label={t("passport")}><span dir="ltr" className="inline-flex items-center gap-1.5 tabular-nums"><Lock className="size-3.5 text-muted-foreground" aria-hidden="true" /><span>{profile.passportLast3 ? `••••••${profile.passportLast3}` : "—"}</span></span></DetailItem>
            {profile.passportExpiry ? <DetailItem label={t("passportExpiry")}>{format.dateTime(new Date(`${profile.passportExpiry}T12:00:00Z`), { dateStyle: "medium" })}</DetailItem> : null}
          </DetailList>
        </CardContent>
      </Card>
      <Card className="bg-surface-subtle">
        <CardHeader className="flex flex-row items-center gap-2.5 pb-2"><MessageCircle className="size-4 text-primary" aria-hidden="true" /><CardTitle className="text-base">{t("correctionTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>{t("correctionDescription")}</p>
          {profile.agencyContactText ? <p dir="auto" className="font-medium text-foreground">{profile.agencyContactText}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
