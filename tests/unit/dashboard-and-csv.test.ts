import { describe, expect, it } from "vitest";
import {
  computeStudentFinanceTotals,
  formatCurrencyAmount,
  formatMinorUnitsToInput,
  getCurrencyDecimals,
} from "@/features/applications/currency";
import { buildCsvDocument, sanitizeCsvCell } from "@/lib/csv";

describe("Module 10: CSV escaping, formula injection defense, and currency totals", () => {
  it("protects cells against spreadsheet formula injection and handles commas, quotes, and nulls", () => {
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
    expect(sanitizeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell("+216 22 334 455")).toBe("'+216 22 334 455");
    expect(sanitizeCsvCell("-100")).toBe("'-100");
    expect(sanitizeCsvCell("@cmd")).toBe("'@cmd");
    expect(sanitizeCsvCell("\t123")).toBe("'\t123");
    expect(sanitizeCsvCell("\rfoo")).toBe('"\'\rfoo"');
    expect(sanitizeCsvCell('Ben "Ali", Seif')).toBe('"Ben ""Ali"", Seif"');
  });

  it("prefixes CSV documents with UTF-8 BOM and preserves Arabic characters", () => {
    const csv = buildCsvDocument(
      ["Prénom", "Nom en arabe", "Téléphone"],
      [["Seïf", "سيف بن علي", "+216 22 334 455"]],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("سيف بن علي");
    expect(csv).toContain("'+216 22 334 455");
  });

  it("keeps currencies strictly separated in minor units including 3-decimal TND", () => {
    expect(getCurrencyDecimals("TND")).toBe(3);
    expect(getCurrencyDecimals("EUR")).toBe(2);
    expect(formatMinorUnitsToInput(125500, "TND")).toBe("125.500");
    expect(formatMinorUnitsToInput(5025, "EUR")).toBe("50.25");

    const summary = computeStudentFinanceTotals(
      [
        { amount: 120000, currency: "TND" },
        { amount: 5000, currency: "EUR" },
        { amount: 30500, currency: "TND" },
      ],
      [{ amount: 40000, currency: "TND" }],
    );

    expect(summary).toEqual([
      { currency: "EUR", totalPaid: 5000, totalReceived: 0, balanceOwed: 5000 },
      { currency: "TND", totalPaid: 150500, totalReceived: 40000, balanceOwed: 110500 },
    ]);
    expect(formatCurrencyAmount(110500, "TND", "en")).toContain("110.500");
  });
});
