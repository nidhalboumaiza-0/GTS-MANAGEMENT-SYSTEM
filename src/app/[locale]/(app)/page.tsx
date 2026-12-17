import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function checkSupabaseConnection() {
  const supabase = await createClient();
  const { error: claimsError } = await supabase.auth.getClaims();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let healthOk = false;

  if (url && key) {
    try {
      const response = await fetch(`${url}/auth/v1/health`, {
        headers: { apikey: key },
        cache: "no-store",
      });
      healthOk = response.ok;
    } catch {
      healthOk = false;
    }
  }

  return {
    claimsOk: !claimsError,
    healthOk,
  };
}

export default async function StaffHomePage() {
  const locale = await getLocale();
  const session = await requireUser();
  const t = await getTranslations("home");
  const tAuth = await getTranslations("auth");
  const status = await checkSupabaseConnection();
  const isRtl = locale === "ar";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-foreground">{t("description")}</p>

          <dl className="grid grid-cols-1 gap-3 rounded-control border border-border bg-muted/40 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("signedInAs")}
              </dt>
              <dd className="font-semibold text-foreground">
                {session.profile.full_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("roleLabel")}
              </dt>
              <dd className="font-semibold text-foreground">
                {tAuth(`roles.${session.profile.role}`)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("directionLabel")}
              </dt>
              <dd className="font-medium text-foreground">
                {isRtl ? t("directionRtl") : t("directionLtr")}
              </dd>
            </div>
          </dl>

          <section
            aria-labelledby="supabase-status-heading"
            className="space-y-3 rounded-control border border-border bg-surface p-4 text-start"
          >
            <h2
              id="supabase-status-heading"
              className="text-sm font-semibold text-foreground"
            >
              {t("supabaseSectionTitle")}
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {t("claimsLabel")}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  {status.claimsOk ? (
                    <CheckCircle2
                      className="size-4 text-success"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className="size-4 text-danger"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {status.claimsOk ? t("statusOk") : t("statusError")}
                  </span>
                </span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {t("healthLabel")}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  {status.healthOk ? (
                    <CheckCircle2
                      className="size-4 text-success"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className="size-4 text-danger"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {status.healthOk ? t("statusOk") : t("statusError")}
                  </span>
                </span>
              </li>
            </ul>
          </section>

          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/admin">
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>{t("adminAreaLink")}</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
