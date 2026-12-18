import { describe, expect, it } from "vitest";
import { getPageItems, parsePageParam } from "@/lib/pagination";

describe("getPageItems", () => {
  it("lists every page when there are 7 or fewer", () => {
    expect(getPageItems(1, 1)).toEqual([1]);
    expect(getPageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps first, last and the current page's neighbours", () => {
    expect(getPageItems(1, 20)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 20]);
    expect(getPageItems(10, 20)).toEqual([1, "ellipsis-start", 9, 10, 11, "ellipsis-end", 20]);
    expect(getPageItems(20, 20)).toEqual([1, "ellipsis-start", 16, 17, 18, 19, 20]);
  });

  it("always shows the same number of slots for long lists", () => {
    for (let page = 1; page <= 30; page += 1) {
      expect(getPageItems(page, 30)).toHaveLength(7);
    }
  });
});

describe("parsePageParam", () => {
  it("reads a positive integer and falls back to 1", () => {
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam(["2"])).toBe(1);
  });
});
