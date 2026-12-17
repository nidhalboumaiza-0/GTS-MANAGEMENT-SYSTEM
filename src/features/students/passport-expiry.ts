import type { PassportExpiryState } from "./types";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Returns today's calendar date (YYYY-MM-DD) in Africa/Tunis timezone.
 */
export function getTodayInTunis(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Adds whole calendar months to a YYYY-MM-DD date string cleanly without timezone drift.
 */
export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);

  const targetMonthTotal = monthIdx + months;
  const targetYear = year + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTarget);

  const yyyy = String(targetYear).padStart(4, "0");
  const mm = String(targetMonth + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getPassportExpiryState(
  passportExpiry: string | null | undefined,
  warningMonths = 6,
  todayTunis: string = getTodayInTunis(),
): PassportExpiryState {
  if (!passportExpiry || !ISO_DATE_RE.test(passportExpiry)) {
    return "none";
  }
  if (passportExpiry < todayTunis) {
    return "expired";
  }
  const threshold = addMonthsToIsoDate(todayTunis, warningMonths);
  if (passportExpiry <= threshold) {
    return "expiring_soon";
  }
  return "ok";
}
