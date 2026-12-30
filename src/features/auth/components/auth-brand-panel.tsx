import { FileCheck2, GraduationCap, ShieldCheck, type LucideIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { CountryFlag } from "@/components/ui/country-flag";

const DESTINATIONS = ["FR", "DE", "IT", "ES", "PT", "RO", "CH"] as const;

const FEATURES: { icon: LucideIcon; key: "files" | "universities" | "trace" }[] = [
  { icon: FileCheck2, key: "files" },
  { icon: GraduationCap, key: "universities" },
  { icon: ShieldCheck, key: "trace" },
];

const DOT_PATTERN = {
  backgroundImage:
    "radial-gradient(color-mix(in srgb, var(--color-brand-panel-foreground) 18%, transparent) 1px, transparent 1px)",
  backgroundSize: "24px 24px",
  maskImage: "linear-gradient(to bottom, black 0%, transparent 75%)",
} as const;

async function DestinationFlags({ label }: { label: string }) {
  const locale = await getLocale();
  const regionNames = new Intl.DisplayNames([locale], { type: "region" });

  return (
    <div className="relative space-y-3">
      <p className="text-sm font-semibold text-brand-panel-foreground/85">{label}</p>
      <ul className="flex flex-wrap gap-2.5">
        {DESTINATIONS.map((code) => (
          <li key={code} title={regionNames.of(code)}>
            <CountryFlag code={code} size="lg" className="w-8 border-brand-panel-foreground/25 shadow-sm" />
            <span className="sr-only">{regionNames.of(code)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface AuthBrandCopy {
  tagline: string;
  headline: string;
  description: string;
  destinations: string;
  features: {
    files: { title: string; text: string };
    universities: { title: string; text: string };
    trace: { title: string; text: string };
  };
}

/** Brand side of the auth screens (large screens only). */
export async function AuthBrandPanel({ copy }: { copy?: AuthBrandCopy }) {
  const t = await getTranslations("auth.shell");
  const tShell = await getTranslations("shell");

  const tagline = copy?.tagline ?? t("tagline");
  const headline = copy?.headline ?? t("headline");
  const description = copy?.description ?? t("description");
  const destinations = copy?.destinations ?? t("destinations");

  return (
    <aside className="relative hidden overflow-hidden bg-brand-panel text-brand-panel-foreground lg:flex lg:flex-col lg:justify-between lg:gap-12 lg:p-12 xl:p-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={DOT_PATTERN} />

      <div className="relative flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-control bg-brand-panel-foreground text-brand-panel shadow-sm">
          <GraduationCap className="size-5" aria-hidden="true" />
        </span>
        <span className="text-lg font-semibold tracking-tight">{tShell("appName")}</span>
      </div>

      <div className="relative max-w-md space-y-10">
        <div className="space-y-4">
          <p className="text-sm font-semibold text-brand-panel-foreground/85">{tagline}</p>
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-balance xl:text-4xl">
            {headline}
          </h2>
          <p className="text-base leading-relaxed text-brand-panel-foreground/85">{description}</p>
        </div>

        <ul className="space-y-5">
          {FEATURES.map(({ icon: Icon, key }) => {
            const featureTitle = copy?.features[key].title ?? t(`features.${key}.title`);
            const featureText = copy?.features[key].text ?? t(`features.${key}.text`);
            return (
              <li key={key} className="flex items-start gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-brand-panel-foreground/10 ring-1 ring-brand-panel-foreground/20">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="font-semibold">{featureTitle}</p>
                  <p className="text-sm leading-relaxed text-brand-panel-foreground/85">{featureText}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <DestinationFlags label={destinations} />
    </aside>
  );
}
