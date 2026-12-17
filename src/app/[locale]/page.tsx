import { CheckCircle2, AlertCircle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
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

export default async function HomePage() {
  const locale = await getLocale();
  const t = await getTranslations("home");
  const status = await checkSupabaseConnection();
  const isRtl = locale === "ar";

  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center p-6">
      <div className="w-full max-w-xl space-y-6 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm">
        <header className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-start">
            <h1 className="text-2xl font-semibold tracking-tight">
              {t("title")}
            </h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          <LanguageSwitcher />
        </header>

        <section className="space-y-2 text-start">
          <p className="text-sm text-foreground">{t("description")}</p>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {t("directionLabel")}:
            </span>{" "}
            {isRtl ? t("directionRtl") : t("directionLtr")}
          </p>
        </section>

        <section
          aria-labelledby="supabase-status-heading"
          className="space-y-3 rounded-lg border border-border bg-muted/40 p-4 text-start"
        >
          <h2
            id="supabase-status-heading"
            className="text-sm font-semibold text-foreground"
          >
            {t("supabaseSectionTitle")}
          </h2>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t("claimsLabel")}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                {status.claimsOk ? (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-4" aria-hidden="true" />
                )}
                <span>{status.claimsOk ? t("statusOk") : t("statusError")}</span>
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t("healthLabel")}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                {status.healthOk ? (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-4" aria-hidden="true" />
                )}
                <span>{status.healthOk ? t("statusOk") : t("statusError")}</span>
              </span>
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
