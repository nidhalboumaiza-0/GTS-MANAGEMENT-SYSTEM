"use client";

import { CalendarDays, Lock, Mail, MapPin, MessageCircle, Phone, Shield } from "lucide-react";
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
  const t = useTranslations("portal.profile");
  const locale = useLocale();
  const country = pickLocaleName(locale, profile.countryNameFr, profile.countryNameEn, profile.countryNameAr);
  const level = pickLocaleName(locale, profile.levelNameFr, profile.levelNameEn, profile.levelNameAr);
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-border bg-primary-subtle/40 px-5 py-5 sm:px-6">
      <StudentAvatar name={fullName} size="lg" className="border-primary-border" />
      <div className="min-w-0 space-y-1">
        <h2 className="truncate text-xl font-bold text-foreground">{fullName}</h2>
        {profile.nameAr ? <p dir="auto" className="w-fit text-sm text-muted-foreground">{profile.nameAr}</p> : null}
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <CountryLabel code={profile.countryCode} name={country} size="sm" />
          <span aria-hidden="true">•</span>
          <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground">{level}</span>
          <span className="rounded-full border border-primary-border bg-surface px-2.5 py-0.5 text-xs font-medium text-primary">{t(`studyPathValues.${profile.studyPath}`)}</span>
        </div>
      </div>
    </div>
  );
}

function IconValue({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

function ProfileContactCard({ agencyContactText }: { agencyContactText: string }) {
  const t = useTranslations("portal.profile");
  return (
    <Card className="bg-surface-subtle">
      <CardHeader className="flex flex-row items-center gap-2.5 pb-2">
        <span className="flex size-8 items-center justify-center rounded-control bg-surface text-primary" aria-hidden="true">
          <MessageCircle className="size-4" />
        </span>
        <CardTitle className="text-base">{t("correctionTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>{t("correctionDescription")}</p>
        {agencyContactText ? (
          <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface px-3.5 py-2.5 text-foreground">
            <Shield className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p dir="auto" className="text-sm font-medium">{agencyContactText}</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PortalProfileView({ profile }: { profile: ProfileData }) {
  const t = useTranslations("portal.profile");
  const format = useFormatter();
  const fullName = `${profile.firstName} ${profile.lastName}`;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      <Card className="overflow-hidden">
        <ProfileHeroHeader profile={profile} fullName={fullName} />
        <CardContent className="p-5 sm:p-6">
          <DetailList className="grid-cols-1 gap-5 sm:grid-cols-2">
            <DetailItem label={t("email")}><IconValue icon={Mail}><span dir="ltr">{profile.email ?? "—"}</span></IconValue></DetailItem>
            <DetailItem label={t("phone")}><IconValue icon={Phone}><span dir="ltr">{profile.phone ?? "—"}</span></IconValue></DetailItem>
            <DetailItem label={t("address")}><IconValue icon={MapPin}>{profile.address ?? "—"}</IconValue></DetailItem>
            <DetailItem label={t("studyPathLabel")}>{t(`studyPathValues.${profile.studyPath}`)}</DetailItem>
            <DetailItem label={t("passport")}><IconValue icon={Lock}><span dir="ltr" className="tabular-nums">{profile.passportLast3 ? `••••••${profile.passportLast3}` : "—"}</span></IconValue></DetailItem>
            {profile.passportExpiry ? <DetailItem label={t("passportExpiry")}><IconValue icon={CalendarDays}>{format.dateTime(new Date(`${profile.passportExpiry}T12:00:00Z`), { dateStyle: "medium" })}</IconValue></DetailItem> : null}
          </DetailList>
        </CardContent>
      </Card>
      <ProfileContactCard agencyContactText={profile.agencyContactText} />
    </div>
  );
}
