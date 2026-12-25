export const SUPPORTED_FEE_CURRENCIES = ["EUR", "USD", "CHF", "GBP", "TND", "RON"] as const;
export type SupportedFeeCurrency = (typeof SUPPORTED_FEE_CURRENCIES)[number];

const CURRENCY_ALIASES: Record<string, SupportedFeeCurrency> = {
  eur: "EUR",
  euro: "EUR",
  euros: "EUR",
  "€": "EUR",
  "يورو": "EUR",
  usd: "USD",
  dollar: "USD",
  dollars: "USD",
  "us$": "USD",
  "$": "USD",
  "دولار": "USD",
  chf: "CHF",
  "franc suisse": "CHF",
  "francs suisses": "CHF",
  "swiss franc": "CHF",
  "swiss francs": "CHF",
  "فرنك سويسري": "CHF",
  gbp: "GBP",
  pound: "GBP",
  pounds: "GBP",
  livre: "GBP",
  livres: "GBP",
  "livre sterling": "GBP",
  "£": "GBP",
  "جنيه": "GBP",
  tnd: "TND",
  dt: "TND",
  dinar: "TND",
  dinars: "TND",
  "dinar tunisien": "TND",
  "dinars tunisiens": "TND",
  "دينار": "TND",
  "دينار تونسي": "TND",
  ron: "RON",
  leu: "RON",
  lei: "RON",
  "romanian leu": "RON",
};

/** Converts common currency words/symbols into an ISO code. Returns null when unknown (never guesses EUR). */
export function normalizeFeeCurrency(raw: string | null | undefined): SupportedFeeCurrency | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (!cleaned) return null;
  return CURRENCY_ALIASES[cleaned] ?? null;
}

export function currencyDecimals(code: string | null | undefined): number {
  return code?.trim().toUpperCase() === "TND" ? 3 : 2;
}

export function formatMinorToMajorInput(amountMinor: number | null, currency: string | null): string {
  if (amountMinor === null || !Number.isFinite(amountMinor)) return "";
  const dec = currencyDecimals(currency);
  return (amountMinor / 10 ** dec).toFixed(dec).replace(/\.?0+$/, "");
}

export function parseMajorInputToMinor(raw: string, currency: string | null): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 10 ** currencyDecimals(currency));
}
