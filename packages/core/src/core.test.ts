import { describe, expect, it } from "vitest";
import {
  dailyInterest, interestBetween, monthInterest,
  addMonths, annuityDueFactor, cycleFor, loanStatus, monthlyPayment, nextDue, paymentsMade, pendingStatements,
  projectRetirement, recurringDepositFV, recurringRoundsValue, round2,
} from "./index";

describe("loan", () => {
  it("PMT for a 3M home loan at 6% over 30 years", () => {
    expect(round2(monthlyPayment({ principal: 3_000_000, annualRate: 0.06, termMonths: 360, method: "reducing", firstPaymentDate: null })))
      .toBe(17986.52);
  });
  it("flat-rate car loan", () => {
    // 600k, 2.5% flat, 60 months -> (600k + 600k*0.025*5)/60 = 11,250
    expect(monthlyPayment({ principal: 600_000, annualRate: 0.025, termMonths: 60, method: "flat", firstPaymentDate: null })).toBe(11250);
  });
  it("counts payments made including the first-payment day", () => {
    expect(paymentsMade(new Date(2020, 0, 15), 360, new Date(2026, 11, 11))).toBe(83);
    expect(paymentsMade(new Date(2020, 0, 15), 360, new Date(2026, 11, 15))).toBe(84);
    expect(paymentsMade(new Date(2027, 0, 1), 12, new Date(2026, 11, 11))).toBe(0);
  });
  it("status of a finished loan", () => {
    const s = loanStatus({ principal: 12000, annualRate: 0, termMonths: 12, method: "reducing", firstPaymentDate: new Date(2024, 0, 1) }, new Date(2026, 0, 1));
    expect(s.done).toBe(true);
    expect(s.balance).toBe(0);
    expect(s.lastPaymentDate).toEqual(new Date(2024, 11, 1));
  });
  it("addMonths clamps to month end", () => {
    expect(addMonths(new Date(2025, 0, 31), 1)).toEqual(new Date(2025, 1, 28));
  });
});

describe("deposit", () => {
  it("recurring deposit FV matches the spreadsheet (5,000 x 24 @ 2.5%)", () => {
    expect(round2(recurringDepositFV(5000, 0.025, 24))).toBe(123175.49);
  });
  it("caps rounds at the months left before retirement", () => {
    const r = recurringRoundsValue(5000, 0.025, 24, 30, 50);
    expect(r.maxRounds).toBe(2);
    expect(r.roundsUsed).toBe(2);
    expect(round2(r.value)).toBe(246350.98);
  });
});

describe("credit card", () => {
  it("purchase after statement day rolls to next statement", () => {
    const c = cycleFor(new Date(2026, 0, 20), 15, 5);
    expect(c.statementDate).toEqual(new Date(2026, 1, 15));
    expect(c.dueDate).toEqual(new Date(2026, 2, 5));
  });
  it("next due is the closed statement's due date when still ahead", () => {
    const c = nextDue(new Date(2026, 0, 20), 15, 5); // statement 15 Jan closed, due 5 Feb
    expect(c.dueDate).toEqual(new Date(2026, 1, 5));
  });

  it("is due the month after the statement even when dueDay > statementDay", () => {
    const c = cycleFor(new Date(2026, 0, 2), 3, 23); // statement 3 Jan
    expect(c.statementDate).toEqual(new Date(2026, 0, 3));
    expect(c.dueDate).toEqual(new Date(2026, 1, 23)); // after the next cut-off (3 Feb)
    // on 12 Jan two statements are open: 3 Dec (due 23 Jan) and 3 Jan (due 23 Feb); the older one is next
    expect(pendingStatements(new Date(2026, 0, 12), 3, 23).map((c) => c.dueDate)).toEqual([new Date(2026, 0, 23), new Date(2026, 1, 23)]);
    expect(nextDue(new Date(2026, 0, 12), 3, 23).dueDate).toEqual(new Date(2026, 0, 23));
  });

  it("between the cut-off and the due date, the closed statement is next", () => {
    // statement 19th, due 3rd: on 20 Dec the 19 Dec statement is due 3 Jan
    const c = nextDue(new Date(2026, 11, 20), 19, 3);
    expect(c.statementDate).toEqual(new Date(2026, 11, 19));
    expect(c.dueDate).toEqual(new Date(2027, 0, 3));
  });

  it("on the statement day itself the cycle is still open", () => {
    expect(pendingStatements(new Date(2026, 11, 19), 19, 3)).toEqual([]);
    expect(nextDue(new Date(2026, 11, 19), 19, 3).statementDate).toEqual(new Date(2026, 11, 19));
  });

  it("before the cut-off, with last month's bill past due, the open cycle is next", () => {
    // statement 25th, due 14th: on 20 Dec the 25 Nov statement was due 14 Dec
    const c = nextDue(new Date(2026, 11, 20), 25, 14);
    expect(c.statementDate).toEqual(new Date(2026, 11, 25));
    expect(c.dueDate).toEqual(new Date(2027, 0, 14));
  });
});

describe("retirement", () => {
  it("annuity-due factor with zero rate is n", () => {
    expect(annuityDueFactor(0, 30)).toBe(30);
  });
  it("projects and finds when the target is reached", () => {
    const r = projectRetirement({
      currentAge: 35, retireAge: 60, lifeExpectancy: 90, currentAssets: 500_000,
      preReturn: 0.05, postReturn: 0.03, monthlySaving: 20_000, savingGrowth: 0.03, inflation: 0.02,
      monthlyExpenseToday: 40_000, monthlyIncomeToday: 0, lumpSumToday: 1_000_000,
    });
    expect(r.yearsToRetire).toBe(25);
    expect(r.rows).toHaveLength(56);
    expect(r.target).toBeGreaterThan(13_000_000);
    // closing the gap with extraMonthlyNeeded should land on the target
    const fixed = projectRetirement({
      currentAge: 35, retireAge: 60, lifeExpectancy: 90, currentAssets: 500_000,
      preReturn: 0.05, postReturn: 0.03, monthlySaving: 20_000 + r.extraMonthlyNeeded, savingGrowth: 0.03, inflation: 0.02,
      monthlyExpenseToday: 40_000, monthlyIncomeToday: 0, lumpSumToday: 1_000_000,
    });
    expect(Math.abs(fixed.gapAtRetire)).toBeLessThan(1);
  });
  it("saves installments freed when loans end", () => {
    const base = {
      currentAge: 40, retireAge: 45, lifeExpectancy: 80, currentAssets: 0, preReturn: 0, postReturn: 0,
      monthlySaving: 0, savingGrowth: 0, inflation: 0, monthlyExpenseToday: 0, monthlyIncomeToday: 0, lumpSumToday: 0,
      installmentByYear: [10_000, 10_000, 0, 0, 0],
    };
    expect(projectRetirement(base).projectedAtRetire).toBe(3 * 12 * 10_000);
  });
});

import { median, ssoPension, weightedReturn } from "./retirement";
import { ssoWageCap } from "./tax";

describe("retirement assumptions from data", () => {
  it("weights returns by value, falls back when empty", () => {
    expect(weightedReturn([{ value: 300, rate: 0.07 }, { value: 100, rate: 0.01 }], 0.02)).toBeCloseTo(0.055, 6);
    expect(weightedReturn([], 0.02)).toBe(0.02);
  });
  it("median", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it("social security pension", () => {
    expect(ssoPension("s33", 50_000, 60).monthly).toBeCloseTo(ssoWageCap() * (0.2 + 0.015 * 23), 6); // 38 years, wage at the ceiling
    expect(ssoPension("s39", 0, 60).monthly).toBeCloseTo(4_800 * (0.2 + 0.015 * 23), 6);
    expect(ssoPension("s33", 20_000, 35).monthly).toBe(0); // 13 years: lump sum, not a pension
    expect(ssoPension("s40", 20_000, 60).monthly).toBe(0);
  });
});

import { formatBaht as _fb, formatPct as _fp, noNegZero as _nz } from "./money";
describe("no negative zero", () => {
  it("shows 0 instead of -0", () => {
    expect(_nz(-0.004)).toBe(0);
    expect(Object.is(_nz(-0.001, 0), 0)).toBe(true);
    expect(_fb(-0.004)).not.toContain("-");
    expect(_fb(-0.4, 0)).not.toContain("-");
    expect(_fp(-0.00001)).toBe("0.00%");
    expect(_fb(-12.5)).toContain("-");
  });
});

describe("daily interest (bank formula)", () => {
  it("balance × rate × days / days in that year", () => {
    expect(dailyInterest(100_000, 0.015, 31, 2025)).toBeCloseTo(127.40, 2); // 100,000 × 1.5% × 31/365
    expect(dailyInterest(100_000, 0.015, 31, 2028)).toBeCloseTo(127.05, 2); // leap year: /366
  });
  it("months follow their real length", () => {
    expect(monthInterest(100_000, 0.015, 2026, 2)).toBeCloseTo(115.07, 2); // 28 days
    expect(monthInterest(100_000, 0.015, 2028, 2)).toBeCloseTo(118.85, 2); // 29/366
  });
  it("a whole year is balance × rate, split across years by each one's length", () => {
    expect(interestBetween(100_000, 0.015, "2026-01-01", "2027-01-01")).toBeCloseTo(1500, 6);
    expect(interestBetween(100_000, 0.015, "2028-01-01", "2029-01-01")).toBeCloseTo(1500, 6);
    // Dec 2027 (31/365) + Jan 2028 (31/366)
    expect(interestBetween(100_000, 0.015, "2027-12-01", "2028-02-01")).toBeCloseTo(127.40 + 127.05, 1);
  });
});
