import { describe, expect, it } from "vitest";
import { pickDefaultApplicationId } from "@/features/pdf-forms/application-picker";
import { CERFA_14571_06_SHA256, getVerifiedPresetByHash } from "@/features/pdf-forms/presets/cerfa-14571-06";

describe("Part A: Visa form screen helpers (A4, A5)", () => {
  it("A4: preselects ONLY when there is exactly one accepted application", () => {
    expect(pickDefaultApplicationId([{ id: "g", status: "preparing" }, { id: "l", status: "accepted" }])).toBe("l");
    expect(pickDefaultApplicationId([{ id: "a", status: "accepted" }, { id: "b", status: "accepted" }])).toBe("");
    expect(pickDefaultApplicationId([{ id: "r", status: "refused" }, { id: "w", status: "withdrawn" }])).toBe("");
    expect(pickDefaultApplicationId([{ id: "p", status: "preparing" }])).toBe("");
    expect(pickDefaultApplicationId([])).toBe("");
  });

  it("A5: verified preset lookup stays deterministic for Cerfa 14571*06 SHA-256", () => {
    const preset = getVerifiedPresetByHash(CERFA_14571_06_SHA256);
    expect(preset).not.toBeNull();
    expect(preset!.mapping.some((b) => b.questionNumber === "Q29b" && /bourse/i.test(b.questionLabel ?? ""))).toBe(true);
    expect(preset!.mapping.some((b) => b.questionNumber === "Q8" && b.questionLabel === "Sexe")).toBe(true);
  });
});
