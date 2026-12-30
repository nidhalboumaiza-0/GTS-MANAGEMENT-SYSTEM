"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import type { z } from "zod";
import type { portalProfileResponseSchema } from "../schemas";

type ProfileData = z.infer<typeof portalProfileResponseSchema>;

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

export function PortalProfileView({ profile }: { profile: ProfileData }) {
  const t = useTranslations("portal.profile");
  const locale = useLocale();
  const format = useFormatter();
  const country = pickLocaleName(locale, profile.countryNameFr, profile.countryNameEn, profile.countryNameAr);
  const level = pickLocaleName(locale, profile.levelNameFr, profile.levelNameEn, profile.levelNameAr);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-base text-muted-foreground">{t("subtitle")}</p>
      </div>
      <Card>
        <CardContent className="p-5">
          <DetailList className="grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem label={t("fullName")}>{`${profile.firstName} ${profile.lastName}`}</DetailItem>
            {profile.nameAr ? <DetailItem label={t("nameAr")}><span dir="rtl">{profile.nameAr}</span></DetailItem> : null}
            <DetailItem label={t("destination")}><CountryLabel code={profile.countryCode} name={country} size="sm" /></DetailItem>
            <DetailItem label={t("level")}>{level}</DetailItem>
            <DetailItem label={t("email")}><span dir="ltr">{profile.email ?? "—"}</span></DetailItem>
            <DetailItem label={t("phone")}><span dir="ltr">{profile.phone ?? "—"}</span></DetailItem>
            <DetailItem label={t("address")}>{profile.address ?? "—"}</DetailItem>
            <DetailItem label={t("passport")}>
              <span dir="ltr" className="tabular-nums">{profile.passportLast3 ? `••••••${profile.passportLast3}` : "—"}</span>
            </DetailItem>
            {profile.passportExpiry ? (
              <DetailItem label={t("passportExpiry")}>
                {format.dateTime(new Date(`${profile.passportExpiry}T12:00:00Z`), { dateStyle: "medium" })}
              </DetailItem>
            ) : null}
          </DetailList>
        </CardContent>
      </Card>
      <Card className="bg-surface-subtle">
        <CardHeader><CardTitle className="text-base">{t("correctionTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>{t("correctionDescription")}</p>
          {profile.agencyContactText ? <p dir="auto" className="font-medium text-foreground">{profile.agencyContactText}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
