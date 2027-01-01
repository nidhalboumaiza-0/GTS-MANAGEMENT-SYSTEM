import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { TrainingCentreFormView } from "@/features/training-centres";
import { getTrainingCentreDetail, getTrainingCentreFormOptions } from "@/features/training-centres/queries";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function EditTrainingCentrePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const [detail, options] = await Promise.all([
    getTrainingCentreDetail(activeLocale, id),
    getTrainingCentreFormOptions(activeLocale),
  ]);
  if (!detail) notFound();
  return <TrainingCentreFormView detail={detail} countries={options.countries} fields={options.fields} />;
}
