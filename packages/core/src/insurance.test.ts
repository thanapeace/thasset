import { describe, expect, it } from "vitest";
import { defaultTaxType, nextPremium, policyActive, premiumDates, premiumsInYear, yearlyPremium } from "./insurance";

const base = { premium: 1_000, startDate: "2024-03-31", payYears: null, endDate: null };

describe("insurance premiums", () => {
  it("monthly premiums in a year, day clamped to short months", () => {
    const p = { ...base, frequency: "monthly" as const };
    expect(premiumDates(p, "2026-01-01", "2026-03-31")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(premiumsInYear(p, 2026)).toBe(12_000);
    expect(premiumsInYear(p, 2024)).toBe(10_000); // March to December
  });
  it("stops after the paying years", () => {
    const p = { ...base, frequency: "annual" as const, payYears: 2 };
    expect(premiumsInYear(p, 2024)).toBe(1_000);
    expect(premiumsInYear(p, 2025)).toBe(1_000);
    expect(premiumsInYear(p, 2026)).toBe(0);
    expect(nextPremium(p, new Date(2026, 0, 1))).toBeNull();
    expect(yearlyPremium(p, new Date(2026, 0, 1))).toBe(0);
  });
  it("stops when the cover ends", () => {
    const p = { ...base, frequency: "quarterly" as const, endDate: "2026-07-01" };
    expect(premiumDates(p, "2026-01-01", "2026-12-31")).toEqual(["2026-03-31", "2026-06-30"]);
    expect(policyActive(p, new Date(2026, 6, 2))).toBe(false);
  });
  it("next premium and yearly cost", () => {
    const p = { ...base, frequency: "semiannual" as const };
    expect(nextPremium(p, new Date(2026, 11, 12))).toBe("2027-03-31");
    expect(yearlyPremium(p, new Date(2026, 11, 12))).toBe(2_000);
  });
  it("a single premium counts once", () => {
    const p = { ...base, frequency: "single" as const, premium: 50_000 };
    expect(premiumsInYear(p, 2024)).toBe(50_000);
    expect(premiumsInYear(p, 2025)).toBe(0);
  });
  it("usual tax deduction by kind", () => {
    expect(defaultTaxType("savings")).toBe("life");
    expect(defaultTaxType("critical_illness")).toBe("health");
    expect(defaultTaxType("car")).toBe("none");
  });
});
