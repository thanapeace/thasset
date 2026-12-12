import { describe, expect, it } from "vitest";
import { adviseDeposits, currentInterest, grossAt, estimateMarginalRate, interestTax, rateSuggestion, type RateOption } from "./index";

const R = (id: number, productType: RateOption["productType"], rate: number, termMonths: number | null = null): RateOption =>
  ({ id, institution: `B${id}`, product: `P${id}`, productType, termMonths, rate });

describe("tax estimate", () => {
  it("brackets with standard deductions", () => {
    expect(estimateMarginalRate(0)).toBe(0);
    expect(estimateMarginalRate(25_000 * 12)).toBe(0); // 300k - 100k - 60k = 140k taxable
  });
  it("salary 50k/month -> 600k - 100k - 60k = 440k taxable -> 10%", () => {
    expect(estimateMarginalRate(600_000)).toBe(0.1);
    expect(interestTax(0.1)).toBe(0.1);
    expect(interestTax(0.3)).toBe(0.15);
  });
});

describe("adviseDeposits", () => {
  const rates = [R(1, "savings", 0.005), R(2, "digital_savings", 0.015), R(3, "fixed", 0.02, 12), R(4, "fixed", 0.025, 24), R(5, "tax_free", 0.022, 24)];

  it("emergency fund to best savings, spare to the best ≤12-month option, surplus to tax-free FD", () => {
    const a = adviseDeposits({
      accounts: [{ balance: 500_000, rate: 0.005, type: "savings", taxFree: false }],
      monthlyIncome: 50_000, monthlyExpense: 30_000, rates,
    });
    expect(a.marginalRate).toBe(0.1);
    expect(a.emergencyTarget).toBe(180_000);
    expect(a.emergency?.option.id).toBe(2);
    expect(a.emergency?.amount).toBe(180_000);
    // savings 1.5% tax-free beats 12m fixed 2% * 0.9 = 1.8%? no: 1.8% > 1.5% -> fixed
    expect(a.spare?.option.id).toBe(3);
    expect(a.spare?.netRate).toBeCloseTo(0.018);
    expect(a.monthly?.option.id).toBe(5);
    expect(a.monthly?.monthlyAmount).toBe(20_000);
    expect(a.currentYearlyNet).toBe(2500);
    expect(a.plannedYearlyNet).toBeGreaterThan(a.currentYearlyNet);
    expect(a.savingsCapHit).toBe(false);
  });

  it("never suggests a second tax-free FD (one account per person)", () => {
    const a = adviseDeposits({
      accounts: [
        { balance: 500_000, rate: 0.005, type: "savings", taxFree: false },
        { balance: 0, rate: 0.022, type: "tax_free", taxFree: true }, // already open, even if empty
      ],
      monthlyIncome: 50_000, monthlyExpense: 30_000, rates,
    });
    expect(a.monthly?.option.productType).not.toBe("tax_free");
    expect(a.monthly?.option.id).toBe(2); // the surplus goes to the best savings
  });

  it("taxes savings when the plan passes the 20,000 interest cap", () => {
    const a = adviseDeposits({
      accounts: [{ balance: 3_000_000, rate: 0, type: "cash", taxFree: false }],
      monthlyIncome: 200_000, monthlyExpense: 100_000, rates: [R(2, "digital_savings", 0.015)],
    });
    expect(a.savingsCapHit).toBe(true);
    expect(a.emergency?.netRate).toBeCloseTo(0.015 * 0.85);
  });

  it("no rates on file -> no picks", () => {
    const a = adviseDeposits({ accounts: [{ balance: 1000, rate: 0, type: "cash", taxFree: false }], monthlyIncome: 0, monthlyExpense: 0, rates: [] });
    expect(a.emergency).toBeNull();
    expect(a.spare).toBeNull();
    expect(a.monthly).toBeNull();
  });
});

describe("rateSuggestion", () => {
  const accounts = [
    { id: 1, name: "KBank ออมทรัพย์", institutionId: 10, type: "savings", balance: 200_000, rate: 0.0025 },
    { id: 2, name: "SCB ฝากประจำ", institutionId: 20, type: "fixed", balance: 100_000, rate: 0.015 },
  ];
  it("suggests moving the account that gains the most", () => {
    const s = rateSuggestion({ ...R(9, "digital_savings", 0.015), institutionId: 30 }, accounts, 0.15);
    expect(s).toMatchObject({ kind: "move", account: "KBank ออมทรัพย์", amount: 200_000, gain: 2500 });
  });
  it("respects the product's deposit cap", () => {
    const s = rateSuggestion({ ...R(9, "digital_savings", 0.015), institutionId: 30, maxDeposit: 50_000 }, accounts, 0.15);
    expect(s).toMatchObject({ kind: "move", amount: 50_000, gain: 625 });
  });
  it("marks the product the user already holds", () => {
    expect(rateSuggestion({ ...R(9, "fixed", 0.015, 12), institutionId: 20 }, accounts, 0.15)).toEqual({ kind: "yours", account: "SCB ฝากประจำ" });
  });
  it("nothing when no account would gain", () => {
    expect(rateSuggestion({ ...R(9, "savings", 0.001), institutionId: 30 }, accounts, 0.15)).toBeNull();
  });
});

describe("currentInterest", () => {
  it("taxes fixed deposits, not savings under the 20,000 cap or tax-free accounts", () => {
    const now = currentInterest([
      { balance: 100_000, rate: 0.02, type: "savings", taxFree: false },
      { balance: 100_000, rate: 0.02, type: "fixed", taxFree: false },
      { balance: 100_000, rate: 0.02, type: "tax_free", taxFree: true },
      { balance: 0, rate: 0.05, type: "savings", taxFree: false }, // empty: left out
      { balance: 50_000, rate: 0, type: "brokerage", taxFree: false }, // not a deposit
    ], 0.15);
    expect(now.rows).toHaveLength(3);
    expect(now.cash).toBe(300_000);
    expect(now.grossYearly).toBe(6000);
    expect(now.netYearly).toBe(5700); // only the fixed deposit's 2,000 is taxed 15%
    expect(now.savingsCapHit).toBe(false);
  });
  it("taxes all savings interest once it passes 20,000 a year", () => {
    const now = currentInterest([{ balance: 1_000_000, rate: 0.025, type: "savings", taxFree: false }], 0.15);
    expect(now.savingsInterest).toBe(25_000);
    expect(now.savingsCapHit).toBe(true);
    expect(now.netYearly).toBe(21_250);
  });
});

describe("tiered products in advice", () => {
  const tiers = { mode: "whole" as const, tiers: [
    { min: 0, minInclusive: true, max: 1_000_000, maxInclusive: true, rate: 0.0135 },
    { min: 1_000_000, minInclusive: false, max: null, maxInclusive: false, rate: 0.005 },
  ] };
  const product = { id: 1, institutionId: 9, institution: "B", product: "tiered", productType: "savings" as const, termMonths: null, rate: 0.0135, tiers };
  it("a move is valued at the rate for the amount moved", () => {
    const small = rateSuggestion(product, [{ id: 1, name: "a", institutionId: 1, type: "savings", balance: 500_000, rate: 0.0025 }], 0.15);
    expect(small?.kind === "move" && small.netRate).toBeCloseTo(0.0135);
    const big = rateSuggestion(product, [{ id: 1, name: "a", institutionId: 1, type: "savings", balance: 2_000_000, rate: 0.0025 }], 0.15);
    expect(big?.kind === "move" && big.netRate).toBeCloseTo(0.005); // the whole 2M drops to 0.50%
    expect(grossAt(product, 2_000_000)).toBeCloseTo(0.005);
  });
});
