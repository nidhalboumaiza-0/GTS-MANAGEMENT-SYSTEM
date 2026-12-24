import { useFormatter, useLocale } from "next-intl";

const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const ARABIC_RE = /\p{Script=Arabic}/u;
const DAY_MS = 86_400_000;
export const AGENCY_TIME_ZONE = "Africa/Tunis";

/** Noon UTC falls on the same calendar day in Tunis, whatever the season. */
function dayToDate(isoDay: string): Date | null {
  const date = new Date(`${isoDay}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || !date.toISOString().startsWith(isoDay) ? null : date;
}

/** Whole calendar days from the agency's today (taken from `nowIso`) to `isoDay`. */
export function daysUntil(isoDay: string, nowIso: string): number | null {
  const target = dayToDate(isoDay);
  if (!target) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: AGENCY_TIME_ZONE }).format(new Date(nowIso));
  const start = dayToDate(today);
  return start ? Math.round((target.getTime() - start.getTime()) / DAY_MS) : null;
}

export function replaceIsoDates(text: string, formatDay: (isoDay: string) => string): string {
  return text.replace(ISO_DATE_RE, (match) => formatDay(match));
}

export function useMailDates() {
  const format = useFormatter();
  const locale = useLocale();

  function day(isoDay: string, style: "medium" | "long" = "long"): string {
    const date = dayToDate(isoDay);
    return date ? format.dateTime(date, { dateStyle: style, timeZone: AGENCY_TIME_ZONE }) : isoDay;
  }

  return {
    day,
    /** For text written by the AI only; the original email is always shown as it was sent. */
    aiText: (text: string) => {
      // An Arabic month name inside French text (or the opposite) scrambles the reading order.
      const sameScript = ARABIC_RE.test(text) === (locale === "ar");
      return replaceIsoDates(text, (d) => (sameScript ? day(d) : d.split("-").reverse().join("/")));
    },
    received: (iso: string) =>
      format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short", timeZone: AGENCY_TIME_ZONE }),
    receivedShort: (iso: string) =>
      format.dateTime(new Date(iso), { day: "numeric", month: "short", timeZone: AGENCY_TIME_ZONE }),
  };
}
