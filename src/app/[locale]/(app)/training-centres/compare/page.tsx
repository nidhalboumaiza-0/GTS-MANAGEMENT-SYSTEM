import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { TrainingCompareView } from "@/features/training-centres";
import { getTrainingCentresCompareData } from "@/features/training-centres/queries";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function CompareTrainingCentresPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const sp = await searchParams;
  const raw = Array.isArray(sp.ids) ? sp.ids[0] : sp.ids;
  const ids = (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const data = await getTrainingCentresCompareData(activeLocale, ids);
  return <TrainingCompareView selected={data.selected} pickerOptions={data.pickerOptions} />;
}
