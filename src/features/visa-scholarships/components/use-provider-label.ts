import { useTranslations } from "next-intl";

const KNOWN_PROVIDERS = ["government", "foundation", "university", "eu"] as const;

/** The catalog stores some providers as an English code; any other value is a real name. */
export function useProviderLabel() {
  const t = useTranslations("visaScholarships.providers");
  return (provider: string): string => {
    const code = KNOWN_PROVIDERS.find((known) => known === provider.trim().toLowerCase());
    return code ? t(code) : provider;
  };
}
