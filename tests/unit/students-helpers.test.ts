import { describe, expect, it } from "vitest";
import {
  addMonthsToIsoDate,
  getPassportExpiryState,
} from "../../src/features/students/passport-expiry";
import {
  isValidStudentPhone,
  normalizeStudentPhone,
} from "../../src/features/students/phone-utils";

describe("passport expiry helpers", () => {
  it("detects expired, expiring_soon within 6 months, ok, and none", () => {
    const today = "2026-12-18";
    expect(getPassportExpiryState(null, 6, today)).toBe("none");
    expect(getPassportExpiryState("2026-12-17", 6, today)).toBe("expired");
    expect(getPassportExpiryState("2027-03-01", 6, today)).toBe("expiring_soon");
    expect(getPassportExpiryState("2027-06-18", 6, today)).toBe("expiring_soon");
    expect(getPassportExpiryState("2027-06-19", 6, today)).toBe("ok");
  });

  it("handles month-end calendar clamping safely", () => {
    expect(addMonthsToIsoDate("2026-08-31", 6)).toBe("2027-02-28");
  });
});

describe("Tunisian and international phone helpers", () => {
  it("auto-prefixes 8-digit local Tunisian numbers and keeps international numbers", () => {
    expect(normalizeStudentPhone("22123456")).toBe("+216 22 123 456");
    expect(normalizeStudentPhone("+33 6 12 34 56 78")).toBe("+33 6 12 34 56 78");
    expect(normalizeStudentPhone("")).toBeNull();
  });

  it("validates phone inputs cleanly", () => {
    expect(isValidStudentPhone("22123456")).toBe(true);
    expect(isValidStudentPhone("+216 22 123 456")).toBe(true);
    expect(isValidStudentPhone("abc")).toBe(false);
    expect(isValidStudentPhone("1234")).toBe(false);
  });
});
