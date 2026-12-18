import type { AppLocale } from "@/i18n/routing";
import type { CurrencyBalanceSummary, SupportedCurrency } from "./types";

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = [
  "EUR",
  "TND",
  "CHF",
  "RON",
];

const CURRENCY_DECIMALS_MAP: Record<string, number> = {
  TND: 3,
  EUR: 2,
  CHF: 2,
  RON: 2,
};

export function getCurrencyDecimals(currency: string): number {
  return CURRENCY_DECIMALS_MAP[currency.trim().toUpperCase()] ?? 2;
}

export function getDefaultCurrencyForCountry(countryCode: string): SupportedCurrency {
  const code = countryCode.trim().toLowerCase();
  if (code === "ch") return "CHF";
  if (code === "ro") return "RON";
  return "EUR";
}

export function parseAmountToMinorUnits(rawInput: string, currency: string): number | null {
  const normalized = rawInput.trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;

  const decimals = getCurrencyDecimals(currency);
  const [wholePart, fracPart = ""] = normalized.split(".");
  if (fracPart.length > decimals) return null;

  const paddedFrac = fracPart.padEnd(decimals, "0");
  const minor = Number.parseInt(`${wholePart}${paddedFrac}`, 10);
  if (!Number.isSafeInteger(minor) || minor < 0) return null;
  return minor;
}

export function formatMinorUnitsToInput(minorUnits: number, currency: string): string {
  const decimals = getCurrencyDecimals(currency);
  const safe = Math.max(0, Math.trunc(minorUnits));
  const factor = 10 ** decimals;
  const whole = Math.floor(safe / factor);
  const frac = String(safe % factor).padStart(decimals, "0");
  return `${whole}.${frac}`;
}

export function formatCurrencyAmount(
  minorUnits: number,
  currency: string,
  locale: AppLocale,
): string {
  const upper = currency.trim().toUpperCase();
  const decimals = getCurrencyDecimals(upper);
  const factor = 10 ** decimals;
  const intlLocale = locale === "ar" ? "ar-TN" : locale === "fr" ? "fr-FR" : "en-GB";

  try {
    return new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: upper,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(minorUnits / factor);
  } catch {
    return `${formatMinorUnitsToInput(minorUnits, upper)} ${upper}`;
  }
}

export function computeStudentFinanceTotals(
  fees: ReadonlyArray<{ amount: number; currency: string }>,
  payments: ReadonlyArray<{ amount: number; currency: string }>,
): CurrencyBalanceSummary[] {
  const totals = new Map<string, { paid: number; received: number }>();

  for (const fee of fees) {
    const cur = fee.currency.trim().toUpperCase();
    const entry = totals.get(cur) ?? { paid: 0, received: 0 };
    entry.paid += Math.trunc(fee.amount);
    totals.set(cur, entry);
  }

  for (const payment of payments) {
    const cur = payment.currency.trim().toUpperCase();
    const entry = totals.get(cur) ?? { paid: 0, received: 0 };
    entry.received += Math.trunc(payment.amount);
    totals.set(cur, entry);
  }

  return Array.from(totals.entries())
    .map(([currency, { paid, received }]) => ({
      currency,
      totalPaid: paid,
      totalReceived: received,
      balanceOwed: paid - received,
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
