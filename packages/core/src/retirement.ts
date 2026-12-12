import { ssoWageCap } from "./tax";
export interface RetirementInput {
  currentAge: number;
  retireAge: number;
  lifeExpectancy: number;
  /** Assets that count toward retirement today (THB). */
  currentAssets: number;
  /** Annual return before retirement (fraction). */
  preReturn: number;
  /** Annual return after retirement (fraction). */
  postReturn: number;
  /** New money invested per month now. */
  monthlySaving: number;
  /** Yearly growth of the monthly saving (salary raises). */
  savingGrowth: number;
  inflation: number;
  /** Spending per month after retirement, in today's money. */
  monthlyExpenseToday: number;
  /** Pension / rent / dividends per month after retirement, in today's money. */
  monthlyIncomeToday: number;
  /** Extra lump sum kept for health/emergency, in today's money. */
  lumpSumToday: number;
  /**
   * Monthly loan installment still due at the start of each projection year (index 0 = now).
   * Money freed as loans end is saved too: the cash flow really changes.
   */
  installmentByYear?: number[];
}

export interface RetirementRow {
  year: number;
  age: number;
  phase: "saving" | "retired";
  contribution: number;
  withdrawal: number;
  balance: number;
  balanceReal: number;
}

export interface RetirementResult {
  yearsToRetire: number;
  yearsInRetirement: number;
  /** Target in today's money. */
  target: number;
  /** Target in money of the retirement year. */
  targetAtRetire: number;
  projectedAtRetire: number;
  projectedAtRetireReal: number;
  /** Positive = shortfall, negative = surplus (money of the retirement year). */
  gapAtRetire: number;
  /** Extra monthly saving needed from now (growing with savingGrowth) to close the gap. */
  extraMonthlyNeeded: number;
  reachTargetAge: number | null;
  /** Age the money runs out; null = lasts beyond life expectancy. */
  runsOutAge: number | null;
  progress: number;
  rows: RetirementRow[];
}

/** Annuity-due factor: present value of 1/yr for n years paid at the start of each year. */
export function annuityDueFactor(rate: number, n: number): number {
  if (n <= 0) return 0;
  if (Math.abs(rate) < 1e-9) return n;
  return ((1 - Math.pow(1 + rate, -n)) / rate) * (1 + rate);
}

/** FV after n years of 12*X per year growing at g, invested at r (year-end deposits). */
export function growingContributionFactor(r: number, g: number, n: number): number {
  if (n <= 0) return 0;
  if (Math.abs(r - g) < 1e-9) return 12 * n * Math.pow(1 + r, n - 1);
  return (12 * (Math.pow(1 + r, n) - Math.pow(1 + g, n))) / (r - g);
}

export function projectRetirement(i: RetirementInput): RetirementResult {
  const yearsToRetire = Math.max(0, Math.round(i.retireAge - i.currentAge));
  const yearsInRetirement = Math.max(0, Math.round(i.lifeExpectancy - i.retireAge));
  const realPost = (1 + i.postReturn) / (1 + i.inflation) - 1;
  const annualNeedToday = Math.max(0, i.monthlyExpenseToday - i.monthlyIncomeToday) * 12;
  const target = annualNeedToday * annuityDueFactor(realPost, yearsInRetirement) + i.lumpSumToday;
  const targetAtRetire = target * Math.pow(1 + i.inflation, yearsToRetire);

  const inst = i.installmentByYear ?? [];
  const inst0 = inst[0] ?? 0;
  const rows: RetirementRow[] = [];
  let balance = i.currentAssets;
  let reachTargetAge: number | null = null;
  let runsOutAge: number | null = null;
  rows.push({ year: 0, age: i.currentAge, phase: "saving", contribution: 0, withdrawal: 0, balance, balanceReal: balance });
  if (yearsToRetire === 0 && balance >= target) reachTargetAge = i.currentAge;

  const total = yearsToRetire + yearsInRetirement;
  for (let y = 1; y <= total; y++) {
    const age = i.currentAge + y;
    let contribution = 0;
    let withdrawal = 0;
    if (y <= yearsToRetire) {
      contribution = 12 * i.monthlySaving * Math.pow(1 + i.savingGrowth, y - 1);
      contribution += 12 * Math.max(0, inst0 - (inst[y - 1] ?? 0));
      balance = balance * (1 + i.preReturn) + contribution;
    } else {
      withdrawal = annualNeedToday * Math.pow(1 + i.inflation, y - 1);
      balance = Math.max(0, balance - withdrawal) * (1 + i.postReturn);
      if (balance <= 0 && runsOutAge === null) runsOutAge = age - 1;
    }
    const balanceReal = balance / Math.pow(1 + i.inflation, y);
    if (y <= yearsToRetire && reachTargetAge === null && balanceReal >= target) reachTargetAge = age;
    rows.push({ year: y, age, phase: y <= yearsToRetire ? "saving" : "retired", contribution, withdrawal, balance, balanceReal });
  }

  const atRetire = rows[yearsToRetire]!;
  const gapAtRetire = targetAtRetire - atRetire.balance;
  const factor = growingContributionFactor(i.preReturn, i.savingGrowth, yearsToRetire);
  const extraMonthlyNeeded = gapAtRetire <= 0 ? 0 : factor > 0 ? gapAtRetire / factor : gapAtRetire;

  return {
    yearsToRetire,
    yearsInRetirement,
    target,
    targetAtRetire,
    projectedAtRetire: atRetire.balance,
    projectedAtRetireReal: atRetire.balanceReal,
    gapAtRetire,
    extraMonthlyNeeded,
    reachTargetAge,
    runsOutAge,
    progress: target > 0 ? i.currentAssets / target : 0,
    rows,
  };
}

/* ---------- assumptions from the user's own data ---------- */

/**
 * Long-run yearly return by asset type (the pre-retirement return of what the user holds).
 * Deliberately modest (roughly long-term averages for Thai investors, before fees).
 */
export const ASSET_RETURN: Record<string, number> = {
  thai_fund: 0.05, foreign_fund: 0.06, thai_stock: 0.06, foreign_stock: 0.07, etf: 0.07,
  gold: 0.04, crypto: 0.05, bond: 0.03, other: 0.03,
};

/** Value-weighted average return; `fallback` when there's nothing to weigh. */
export function weightedReturn(parts: { value: number; rate: number }[], fallback: number): number {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  if (total <= 0) return fallback;
  return parts.reduce((s, p) => s + Math.max(0, p.value) * p.rate, 0) / total;
}

/** Median of a list (null when empty). */
export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export const SSO_S39_WAGE = 4_800;
export const SSO_PENSION_MIN_YEARS = 15;
/** Age contributions usually start (first job). */
export const WORK_START_AGE = 22;

/**
 * Social security old-age pension per month (ม.33 / ม.39), in today's money: 20% of the wage
 * base for 15 years of contributions, +1.5% per extra year; nothing under 15 years (lump sum
 * instead). Assumes contributions from age 22 until retirement.
 */
export function ssoPension(scheme: string, monthlyWage: number, retireAge: number): { monthly: number; years: number } {
  if (scheme !== "s33" && scheme !== "s39") return { monthly: 0, years: 0 };
  const years = Math.max(0, retireAge - WORK_START_AGE);
  if (years < SSO_PENSION_MIN_YEARS) return { monthly: 0, years };
  // today's wage ceiling: the plan is in today's money
  const wage = scheme === "s39" ? SSO_S39_WAGE : Math.min(Math.max(monthlyWage, 0), ssoWageCap());
  return { monthly: wage * (0.2 + 0.015 * (years - SSO_PENSION_MIN_YEARS)), years };
}
