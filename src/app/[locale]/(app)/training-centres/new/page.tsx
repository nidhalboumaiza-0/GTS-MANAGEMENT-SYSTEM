import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { TrainingCentreFormView } from "@/features/training-centres";
import { getTrainingCentreFormOptions } from "@/features/training-centres/queries";
import { routing, type AppLocale } from "@/i18n/routing";

export default async function NewTrainingCentrePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const activeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  setRequestLocale(activeLocale);
  const options = await getTrainingCentreFormOptions(activeLocale);
  return <TrainingCentreFormView countries={options.countries} fields={options.fields} />;
}
