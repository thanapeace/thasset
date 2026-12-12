import { describe, expect, it } from "vitest";
import { computeIncomeTax, defaultTaxProfile, ssoMaxMonthly, typicalSso } from "./index";

describe("income tax", () => {
  it("salary with provident fund and social security", () => {
    // social security at the 2026 ceiling: 875 × 12
    const r = computeIncomeTax({ ...defaultTaxProfile(600_000), pvdPercent: 5, withheld: 20_000, ssoAmount: 10_500 });
    expect(r.expenses).toBe(100_000);
    expect(r.sso).toBe(10_500);
    expect(r.pvd).toBe(30_000);
    expect(r.taxable).toBe(399_500);
    expect(r.tax).toBe(17_450); // 7,500 + 9,950
    expect(r.marginalRate).toBe(0.1);
    expect(r.balance).toBe(-2550); // refund
  });
  it("business income: 60% expenses, ม.39, bracket tax above the 0.5% minimum", () => {
    const r = computeIncomeTax({ kind: "business", annualIncome: 2_000_000, pvdPercent: 10, sso: "s39", ssoAmount: null, otherDeductions: 0, withheld: 0 });
    expect(r.pvd).toBe(0); // employees only
    expect(r.taxable).toBe(734_816);
    expect(r.tax).toBeCloseTo(62_722.4, 1);
    expect(r.minimumTax).toBe(10_000);
  });
  it("non-salary income ≥ 1M pays at least 0.5%", () => {
    const r = computeIncomeTax({ kind: "freelance", annualIncome: 1_200_000, pvdPercent: 0, sso: "s40", ssoAmount: null, otherDeductions: 1_000_000, withheld: 0 });
    expect(r.bracketTax).toBe(0);
    expect(r.tax).toBe(6000);
  });
  it("no income, no tax", () => {
    expect(computeIncomeTax(defaultTaxProfile(0)).tax).toBe(0);
  });
});

describe("allowances and deductions", () => {
  const base = { ...defaultTaxProfile(1_200_000), sso: "none" as const };

  it("children: 30k each, 60k from the 2nd child born 2018+; parents 30k each up to 4", () => {
    const r = computeIncomeTax({ ...base, children: 3, childrenBonus: 2, parents: 6 });
    expect(r.children).toBe(30_000 + 60_000 * 2);
    expect(r.parents).toBe(120_000);
    // a bonus needs an older child first
    expect(computeIncomeTax({ ...base, children: 1, childrenBonus: 1 }).children).toBe(30_000);
  });

  it("caps mortgage, RMF (with provident fund) and ThaiESG", () => {
    const r = computeIncomeTax({ ...base, pvdPercent: 15, mortgageInterest: 150_000, rmf: 400_000, thaiEsg: 500_000 });
    expect(r.mortgage).toBe(100_000);
    expect(r.pvd).toBe(180_000);
    expect(r.rmf).toBe(320_000); // 500k group cap − 180k PVD (30% of income = 360k)
    expect(r.thaiEsg).toBe(300_000);
  });

  it("uses the user's data when a field is empty, the typed value otherwise", () => {
    const data = { rmf: 60_000, mortgageInterest: 40_000 };
    expect(computeIncomeTax({ ...base }, data)).toMatchObject({ rmf: 60_000, mortgage: 40_000 });
    expect(computeIncomeTax({ ...base, rmf: 0 }, data).rmf).toBe(0);
  });

  it("donations: 10% of income after deductions, education donations count double", () => {
    // net before donations: 1.2M − 100k expenses − 60k personal = 1,040,000 → cap 104,000
    const r = computeIncomeTax({ ...base, donationsDouble: 30_000, donations: 100_000 });
    expect(r.donations).toBeCloseTo(60_000 + (1_040_000 - 60_000) * 0.1, 2);
    expect(r.totalDeductions).toBeCloseTo(60_000 + r.donations, 2);
  });
});

describe("insurance and Easy e-Receipt", () => {
  const base = { kind: "salary" as const, annualIncome: 1_200_000, pvdPercent: 0, sso: "none" as const, ssoAmount: 0, otherDeductions: 0, withheld: 0 };
  it("caps life + health at 100,000 and health at 25,000", () => {
    const r = computeIncomeTax({ ...base, lifeInsurance: 90_000, healthInsurance: 30_000, parentsHealthInsurance: 20_000 });
    expect(r.lifeInsurance).toBe(90_000);
    expect(r.healthInsurance).toBe(10_000);
    expect(r.parentsHealthInsurance).toBe(15_000);
  });
  it("pension: 15% / 200,000, then the unused life-insurance room", () => {
    const r = computeIncomeTax({ ...base, pensionInsurance: 250_000 });
    expect(r.pensionInsurance).toBe(180_000 + 70_000); // 15% of 1.2M, then 70,000 of the life room
  });
  it("pension shares the 500,000 retirement cap with PVD and RMF", () => {
    const r = computeIncomeTax({ ...base, annualIncome: 3_000_000, pvdPercent: 15, rmf: 300_000, pensionInsurance: 200_000, lifeInsurance: 100_000 });
    expect(r.pvd + r.rmf + r.pensionInsurance).toBe(500_000);
  });
  it("Easy e-Receipt: 30,000 general + 20,000 community", () => {
    expect(computeIncomeTax({ ...base, easyReceipt: 40_000, easyReceiptCommunity: 25_000 }).easyReceipt).toBe(50_000);
  });
});

describe("social security", () => {
  it("typical social security follows the year's ceiling", () => {
    const p = defaultTaxProfile(600_000);
    expect(typicalSso(p, 2025)).toBe(9_000);
    expect(typicalSso(p, 2026)).toBe(10_500);
  });
  it("uses the wage cap of the year", () => {
    expect(ssoMaxMonthly(2025)).toBe(750);
    expect(ssoMaxMonthly(2026)).toBe(875);
    expect(ssoMaxMonthly(2032)).toBe(1_150);
  });
});

describe("tax: worked example and caps", () => {
  const base = { kind: "salary" as const, pvdPercent: 0, sso: "s33" as const, otherDeductions: 0, withheld: 0 };
  it("470,000 income, 9,000 social security, 1,000 hospital donation (×2) → 299,000 net, 7,450 tax", () => {
    const r = computeIncomeTax({ ...base, annualIncome: 470_000, ssoAmount: 9_000, donationsDouble: 1_000 });
    expect(r.taxable).toBe(299_000);
    expect(r.tax).toBe(7_450);
  });
  it("social security deduction is capped at the scheme's yearly maximum", () => {
    const r = computeIncomeTax({ ...base, annualIncome: 470_000, ssoAmount: 50_000 });
    expect(r.sso).toBe(ssoMaxMonthly() * 12);
    expect(computeIncomeTax({ ...base, sso: "none", annualIncome: 470_000, ssoAmount: 5_000 }).sso).toBe(0);
  });
});
