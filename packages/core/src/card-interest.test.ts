import { describe, expect, it } from "vitest";
import { cardMinPercent, minimumPayoff } from "./card-interest";

describe("card interest (BOT rules)", () => {
  it("minimum payment is 8% to 2028, then 10%", () => {
    expect(cardMinPercent(2026)).toBe(0.08);
    expect(cardMinPercent(2028)).toBe(0.08);
    expect(cardMinPercent(2029)).toBe(0.1);
  });
  it("credit card: 16% daily, 8% minimum with a 500 floor", () => {
    const p = minimumPayoff(50_000, 0.16, 0.08, 500, new Date(2026, 3, 1)); // April: 30 days
    expect(p.monthlyInterest).toBeCloseTo(50_000 * 0.16 * 30 / 365, 2); // 657.53
    expect(p.minPayment).toBe(4_000);
    expect(p.months).toBeGreaterThan(30);
    expect(p.months).toBeLessThan(80);
    expect(p.totalInterest).toBeGreaterThan(0);
  });
  it("cash line: 3% minimum (500 floor) on 25% costs a lot of interest", () => {
    const p = minimumPayoff(20_000, 0.25, 0.03, 500);
    expect(p.minPayment).toBe(600);
    expect(p.months).not.toBeNull();
    expect(p.totalInterest).toBeGreaterThan(5_000);
  });
  it("a minimum below the interest never pays off", () => {
    expect(minimumPayoff(10_000, 0.25, 0.01).months).toBeNull();
  });
  it("nothing owed", () => {
    expect(minimumPayoff(0, 0.16, 0.08, 500)).toEqual({ monthlyInterest: 0, minPayment: 0, months: 0, totalInterest: 0 });
  });
});

describe("card interest by real month length", () => {
  it("February in a leap year: 29 / 366", () => {
    expect(minimumPayoff(50_000, 0.16, 0.08, 500, new Date(2028, 1, 1)).monthlyInterest).toBeCloseTo(50_000 * 0.16 * 29 / 366, 2);
  });
});
