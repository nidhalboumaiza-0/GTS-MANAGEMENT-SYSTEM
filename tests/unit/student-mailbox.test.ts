import { beforeEach, describe, expect, it } from "vitest";
import { daysUntil, replaceIsoDates } from "@/features/emails/components/mail/mail-dates";
import { foldBody } from "@/features/emails/components/mail/original-email";
import {
  applyReadOverrides,
  getReadOverrides,
  resolveIsRead,
  resolveUnreadCount,
  restoreReadOverrides,
} from "@/features/emails/read-store";

const LOADED = "2026-12-24T10:00:00.000Z";
const LATER = "2026-12-24T10:00:05.000Z";
const change = { studentId: "s1", read: true };

describe("read markers shown before the server answers", () => {
  beforeEach(() => restoreReadOverrides(new Map([...getReadOverrides().keys()].map((id) => [id, undefined]))));

  it("applies while saving, then only over data older than the save", () => {
    applyReadOverrides([{ id: "e1", wasRead: false }], { ...change, savedAt: null });
    expect(resolveIsRead(getReadOverrides(), { id: "e1", isRead: false }, LATER)).toBe(true);

    applyReadOverrides([{ id: "e1", wasRead: false }], { ...change, savedAt: LATER });
    expect(resolveIsRead(getReadOverrides(), { id: "e1", isRead: false }, LOADED)).toBe(true);
    expect(resolveIsRead(getReadOverrides(), { id: "e1", isRead: false }, "2026-12-24T10:01:00.000Z")).toBe(false);
  });

  it("corrects the counter of the right student and ignores changes that cancel out", () => {
    applyReadOverrides([{ id: "e1", wasRead: false }, { id: "e2", wasRead: false }], { ...change, savedAt: LATER });
    const snapshot = { unreadCount: 5, loadedAt: LOADED };
    expect(resolveUnreadCount(getReadOverrides(), "s1", snapshot)).toBe(3);
    expect(resolveUnreadCount(getReadOverrides(), "s2", snapshot)).toBe(5);
    applyReadOverrides([{ id: "e1", wasRead: false }], { ...change, read: false, savedAt: LATER });
    expect(resolveUnreadCount(getReadOverrides(), "s1", snapshot)).toBe(4);
  });
});

describe("dates and long texts of an email", () => {
  it("counts calendar days in the agency time zone, not in UTC", () => {
    expect(daysUntil("2026-12-25", "2026-12-24T22:30:00Z")).toBe(1);
    expect(daysUntil("2026-12-25", "2026-12-24T23:30:00Z")).toBe(0);
    expect(daysUntil("2026-12-20", LOADED)).toBe(-4);
    expect(daysUntil("2026-02-31", LOADED)).toBeNull();
  });

  it("formats ISO dates inside AI text and leaves references alone", () => {
    expect(replaceIsoDates("avant le 2027-03-10, réf. LYO-2027-118", () => "10 mars 2027")).toBe("avant le 10 mars 2027, réf. LYO-2027-118");
  });

  it("folds long emails only, at the end of a sentence", () => {
    expect(foldBody("Bonjour.")).toBeNull();
    const folded = foldBody("Une phrase assez longue pour le test. ".repeat(40));
    expect(folded).toMatch(/test\.$/);
    expect(folded!.length).toBeLessThanOrEqual(600);
  });
});
