import { describe, expect, it } from "vitest";
import {
  computeStudentFinanceTotals,
  formatCurrencyAmount,
  formatMinorUnitsToInput,
  getCurrencyDecimals,
} from "@/features/applications/currency";
import { computeHeatmapBucket, computeTrendPercent } from "@/components/charts/math";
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

  it("computes trend percentages and heatmap intensity buckets accurately", () => {
    expect(computeTrendPercent(12, 10)).toEqual({ percent: 20, direction: "up" });
    expect(computeTrendPercent(8, 10)).toEqual({ percent: -20, direction: "down" });
    expect(computeTrendPercent(5, 5)).toEqual({ percent: 0, direction: "flat" });
    expect(computeTrendPercent(0, 0)).toEqual({ percent: 0, direction: "flat" });
    expect(computeTrendPercent(4, 0)).toEqual({ percent: null, direction: "up" });

    expect(computeHeatmapBucket(0, 10)).toBe(0);
    expect(computeHeatmapBucket(1, 10)).toBe(1);
    expect(computeHeatmapBucket(3, 10)).toBe(2);
    expect(computeHeatmapBucket(6, 10)).toBe(3);
    expect(computeHeatmapBucket(9, 10)).toBe(4);
  });
});
