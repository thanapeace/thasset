import { describe, expect, it } from "vitest";
import { editDistance, fuzzyPrefix } from "./fuzzy";

describe("fuzzy matching", () => {
  it("counts edits and swaps", () => {
    expect(editDistance("bitcoin", "bitcoin")).toBe(0);
    expect(editDistance("bitcion", "bitcoin")).toBe(1);
    expect(editDistance("etherium", "ethereum")).toBe(1);
  });
  it("matches prefixes case-insensitively with a typo or two", () => {
    expect(fuzzyPrefix("BIT", "Bitcoin")).toBe(0);
    expect(fuzzyPrefix("bitcion", "Bitcoin")).toBe(1);
    expect(fuzzyPrefix("etherium", "Ethereum")).toBe(1);
    expect(fuzzyPrefix("dogcoin", "Dogecoin")).toBe(1);
    expect(fuzzyPrefix("sol", "Bitcoin")).toBeNull();
    expect(fuzzyPrefix("bt", "Bitcoin")).toBeNull();
  });
});
