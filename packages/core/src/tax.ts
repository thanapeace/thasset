import { round2 } from "./money";

/**
 * Thai personal income tax (ภ.ง.ด.90/91), simplified to what the app knows about:
 * one main kind of income, personal allowance, social security, provident fund, other deductions.
 *
 * - salary (40(1)) / freelance-service (40(2)): expenses 50%, max 100,000 combined
 * - business & other (40(8)): flat expenses 60%
 * - personal allowance 60,000
 * - provident fund (employees): ≤ 15% of salary, ≤ 500,000
 * - social security: ม.33 5% of wage, wage capped by year (15,000 → 17,500 in 2026, 20,000 in 2029,
 *   23,000 from 2032) · ม.39 432/month · ม.40 70–300/month
 * - non-salary income ≥ 1,000,000: tax is the higher of the bracket tax and 0.5% of that income
 * - children 30,000 each (60,000 from the 2nd child born 2018+) · parents aged 60+ 30,000 each, ≤ 4
 * - mortgage interest ≤ 100,000
 * - RMF ≤ 30% of income, RMF + provident fund ≤ 500,000 · ThaiESG ≤ 30% of income, ≤ 300,000
 * - life insurance ≤ 100,000 · own health insurance ≤ 25,000 (life + health ≤ 100,000) ·
 *   parents' health insurance ≤ 15,000
 * - pension insurance ≤ 15% of income, ≤ 200,000 (more may use the unused life-insurance room);
 *   provident fund + RMF + pension insurance ≤ 500,000
 * - Easy e-Receipt: general shops ≤ 30,000 + community / OTOP ≤ 20,000 (when the government runs it that year)
 * - donations ≤ 10% of income after expenses and the other deductions; education / hospital
 *   donations count double (within the same 10%)
 * Caps change with the tax year: check the Revenue Department's current rules before filing.
 */

export const INCOME_KINDS = ["salary", "freelance", "business"] as const;
export type IncomeKind = (typeof INCOME_KINDS)[number];
export const SSO_SCHEMES = ["s33", "s39", "s40", "none"] as const;
export type SsoScheme = (typeof SSO_SCHEMES)[number];

/** [upper bound of the band, rate] */
export const PIT_BANDS: [number, number][] = [
  [150_000, 0], [300_000, 0.05], [500_000, 0.1], [750_000, 0.15],
  [1_000_000, 0.2], [2_000_000, 0.25], [5_000_000, 0.3], [Infinity, 0.35],
];
export const PERSONAL_ALLOWANCE = 60_000;
export const SSO_S33_RATE = 0.05;
/** ม.33 wage ceiling for a year (raised in steps from 2026). */
export function ssoWageCap(year: number = new Date().getFullYear()): number {
  if (year >= 2032) return 23_000;
  if (year >= 2029) return 20_000;
  if (year >= 2026) return 17_500;
  return 15_000;
}
/** ม.33 contribution ceiling per month for a year: 750 → 875 (2026) → 1,000 (2029) → 1,150 (2032). */
export const ssoMaxMonthly = (year?: number) => ssoWageCap(year) * SSO_S33_RATE;
export const SSO_S39_MONTHLY = 432;
export const SSO_S40_MONTHLY_DEFAULT = 300;
export const PVD_MAX_SHARE = 0.15;
export const PVD_MAX = 500_000;
export const MIN_TAX_THRESHOLD = 1_000_000;
export const MIN_TAX_RATE = 0.005;
export const CHILD_ALLOWANCE = 30_000;
export const CHILD_BONUS_ALLOWANCE = 60_000;
export const PARENT_ALLOWANCE = 30_000;
export const MAX_PARENTS = 4;
export const MORTGAGE_MAX = 100_000;
export const RMF_SHARE = 0.3;
export const RETIREMENT_GROUP_MAX = 500_000;
export const THAI_ESG_SHARE = 0.3;
export const THAI_ESG_MAX = 300_000;
export const DONATION_SHARE = 0.1;
export const LIFE_INSURANCE_MAX = 100_000;
export const HEALTH_INSURANCE_MAX = 25_000;
export const PARENTS_HEALTH_MAX = 15_000;
export const PENSION_SHARE = 0.15;
export const PENSION_MAX = 200_000;
export const EASY_RECEIPT_GENERAL_MAX = 30_000;
export const EASY_RECEIPT_COMMUNITY_MAX = 20_000;

/** Deductions the app can estimate from the user's own data (null when there's nothing to go on). */
export interface TaxDataDeductions {
  rmf: number | null;
  thaiEsg: number | null;
  mortgageInterest: number | null;
  donations: number | null;
  /** premiums paid that year on the insurance page, by the deduction they count toward */
  lifeInsurance?: number | null;
  healthInsurance?: number | null;
  parentsHealthInsurance?: number | null;
  pensionInsurance?: number | null;
}

export interface TaxProfile {
  kind: IncomeKind;
  /** gross income for the year */
  annualIncome: number;
  /** provident fund: employee contribution, % of salary (salary only) */
  pvdPercent: number;
  sso: SsoScheme;
  /** yearly social security contributions; null = typical for the scheme */
  ssoAmount: number | null;
  /** anything else deductible not listed separately */
  otherDeductions: number;
  /** premiums paid this year; blank / 0 = use the insurance page */
  lifeInsurance?: number | null;
  healthInsurance?: number | null;
  parentsHealthInsurance?: number | null;
  pensionInsurance?: number | null;
  /** Easy e-Receipt spending: general shops, and community enterprise / OTOP shops */
  easyReceipt?: number;
  easyReceiptCommunity?: number;
  /** number of children */
  children?: number;
  /** of those: 2nd child onward born 2018 or later (60,000 each) */
  childrenBonus?: number;
  /** parents (own and spouse's) aged 60+ with low income, 0–4 */
  parents?: number;
  /** amounts for the year; null / missing = use what the app found in the user's data */
  rmf?: number | null;
  thaiEsg?: number | null;
  mortgageInterest?: number | null;
  donations?: number | null;
  /** education / hospital donations (counted double) */
  donationsDouble?: number;
  /** tax already withheld / prepaid this year */
  withheld: number;
}

export interface TaxBandRow {
  from: number;
  to: number;
  rate: number;
  amount: number;
  tax: number;
}

export interface TaxResult {
  income: number;
  expenses: number;
  personal: number;
  sso: number;
  pvd: number;
  other: number;
  children: number;
  parents: number;
  mortgage: number;
  rmf: number;
  thaiEsg: number;
  lifeInsurance: number;
  healthInsurance: number;
  parentsHealthInsurance: number;
  pensionInsurance: number;
  easyReceipt: number;
  donations: number;
  totalDeductions: number;
  taxable: number;
  bands: TaxBandRow[];
  bracketTax: number;
  /** 0.5% minimum tax for non-salary income ≥ 1M (0 when not applicable) */
  minimumTax: number;
  tax: number;
  marginalRate: number;
  effectiveRate: number;
  monthly: number;
  withheld: number;
  /** > 0: pay this much more when filing · < 0: refund */
  balance: number;
}

export function typicalSso(p: Pick<TaxProfile, "kind" | "annualIncome" | "sso">, year?: number): number {
  switch (p.sso) {
    case "s33": return Math.min((p.annualIncome / 12) * SSO_S33_RATE, ssoMaxMonthly(year)) * 12;
    case "s39": return SSO_S39_MONTHLY * 12;
    case "s40": return SSO_S40_MONTHLY_DEFAULT * 12;
    default: return 0;
  }
}

/** The most a year's contributions can be under each scheme (what can be deducted). */
export function ssoYearMax(sso: SsoScheme, year?: number): number {
  switch (sso) {
    case "s33": return ssoMaxMonthly(year) * 12;
    case "s39": return SSO_S39_MONTHLY * 12;
    case "s40": return SSO_S40_MONTHLY_DEFAULT * 12;
    default: return 0;
  }
}

export function bandTax(taxable: number): { bands: TaxBandRow[]; tax: number; marginalRate: number } {
  const bands: TaxBandRow[] = [];
  let from = 0;
  let tax = 0;
  let marginalRate = 0;
  for (const [to, rate] of PIT_BANDS) {
    const amount = Math.max(0, Math.min(taxable, to) - from);
    const t = round2(amount * rate);
    bands.push({ from, to, rate, amount: round2(amount), tax: t });
    tax += t;
    if (amount > 0) marginalRate = rate;
    from = to;
    if (taxable <= to) break;
  }
  return { bands, tax: round2(tax), marginalRate };
}

const pos = (n: number | null | undefined) => Math.max(0, Number(n) || 0);

/** `data`: amounts found in the user's records, used where the profile leaves a field empty. */
/** `year`: the tax year (social security ceilings change by year); default this year. */
export function computeIncomeTax(p: TaxProfile, data?: Partial<TaxDataDeductions>, year?: number): TaxResult {
  const income = Math.max(0, p.annualIncome);
  const expenses = p.kind === "business" ? income * 0.6 : Math.min(income * 0.5, 100_000);
  const pvd = p.kind === "salary" ? Math.min(income * Math.min(Math.max(p.pvdPercent, 0), 15) / 100, income * PVD_MAX_SHARE, PVD_MAX) : 0;
  const sso = Math.min(Math.max(0, p.ssoAmount ?? typicalSso(p, year)), ssoYearMax(p.sso, year));
  const other = pos(p.otherDeductions);
  const pick = (own: number | null | undefined, found: number | null | undefined) => pos(own ?? found);

  const kids = Math.floor(pos(p.children));
  const bonusKids = Math.min(Math.floor(pos(p.childrenBonus)), Math.max(kids - 1, 0));
  const children = (kids - bonusKids) * CHILD_ALLOWANCE + bonusKids * CHILD_BONUS_ALLOWANCE;
  const parents = Math.min(Math.floor(pos(p.parents)), MAX_PARENTS) * PARENT_ALLOWANCE;
  const mortgage = Math.min(pick(p.mortgageInterest, data?.mortgageInterest), MORTGAGE_MAX);
  const rmf = Math.max(0, Math.min(pick(p.rmf, data?.rmf), income * RMF_SHARE, RETIREMENT_GROUP_MAX - pvd));
  const thaiEsg = Math.min(pick(p.thaiEsg, data?.thaiEsg), income * THAI_ESG_SHARE, THAI_ESG_MAX);

  // premiums: what the user typed, else what the insurance page adds up (0 counts as not typed: older saves stored 0)
  const premium = (own: number | null | undefined, found: number | null | undefined) => pos(own || found);
  const lifeInsurance = Math.min(premium(p.lifeInsurance, data?.lifeInsurance), LIFE_INSURANCE_MAX);
  const healthInsurance = Math.min(premium(p.healthInsurance, data?.healthInsurance), HEALTH_INSURANCE_MAX, LIFE_INSURANCE_MAX - lifeInsurance);
  const parentsHealthInsurance = Math.min(premium(p.parentsHealthInsurance, data?.parentsHealthInsurance), PARENTS_HEALTH_MAX);
  // pension insurance: its own cap (shared with PVD + RMF), then whatever life-insurance room is left
  const pensionPaid = premium(p.pensionInsurance, data?.pensionInsurance);
  const pensionOwn = Math.max(0, Math.min(pensionPaid, income * PENSION_SHARE, PENSION_MAX, RETIREMENT_GROUP_MAX - pvd - rmf));
  const pensionAsLife = Math.min(pensionPaid - pensionOwn, LIFE_INSURANCE_MAX - lifeInsurance - healthInsurance);
  const pensionInsurance = pensionOwn + Math.max(0, pensionAsLife);
  const easyReceipt = Math.min(pos(p.easyReceipt), EASY_RECEIPT_GENERAL_MAX) + Math.min(pos(p.easyReceiptCommunity), EASY_RECEIPT_COMMUNITY_MAX);

  const beforeDonations = PERSONAL_ALLOWANCE + sso + pvd + other + children + parents + mortgage + rmf + thaiEsg
    + lifeInsurance + healthInsurance + parentsHealthInsurance + pensionInsurance + easyReceipt;
  const net = Math.max(0, income - expenses - beforeDonations);
  const double = Math.min(pos(p.donationsDouble) * 2, net * DONATION_SHARE);
  const general = Math.min(pick(p.donations, data?.donations), (net - double) * DONATION_SHARE);
  const donations = double + general;

  const totalDeductions = beforeDonations + donations;
  const taxable = Math.max(0, income - expenses - totalDeductions);
  const { bands, tax: bracketTax, marginalRate } = bandTax(taxable);
  const minimumTax = p.kind !== "salary" && income >= MIN_TAX_THRESHOLD ? round2(income * MIN_TAX_RATE) : 0;
  const tax = Math.max(bracketTax, minimumTax);
  return {
    income: round2(income), expenses: round2(expenses), personal: PERSONAL_ALLOWANCE, sso: round2(sso), pvd: round2(pvd), other: round2(other),
    children: round2(children), parents: round2(parents), mortgage: round2(mortgage), rmf: round2(rmf), thaiEsg: round2(thaiEsg), donations: round2(donations),
    lifeInsurance: round2(lifeInsurance), healthInsurance: round2(healthInsurance), parentsHealthInsurance: round2(parentsHealthInsurance),
    pensionInsurance: round2(pensionInsurance), easyReceipt: round2(easyReceipt),
    totalDeductions: round2(totalDeductions), taxable: round2(taxable), bands, bracketTax, minimumTax, tax,
    marginalRate, effectiveRate: income > 0 ? tax / income : 0, monthly: round2(tax / 12),
    withheld: round2(Math.max(0, p.withheld)), balance: round2(tax - Math.max(0, p.withheld)),
  };
}

/** A starting profile from what the app knows (income from transactions). */
export function defaultTaxProfile(annualIncome: number): TaxProfile {
  return { kind: "salary", annualIncome: round2(annualIncome), pvdPercent: 0, sso: "s33", ssoAmount: null, otherDeductions: 0, withheld: 0 };
}
