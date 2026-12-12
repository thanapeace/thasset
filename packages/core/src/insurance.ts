import { round2 } from "./money";

/**
 * Insurance policies: when premiums fall due, what they cost a year, and which tax deduction they
 * count toward. Dates are ISO strings (YYYY-MM-DD) in local time.
 */

export const INSURANCE_KINDS = ["life", "health", "accident", "critical_illness", "pension", "savings", "car", "home", "travel", "other"] as const;
export type InsuranceKind = (typeof INSURANCE_KINDS)[number];
export const PREMIUM_FREQUENCIES = ["monthly", "quarterly", "semiannual", "annual", "single"] as const;
export type PremiumFrequency = (typeof PREMIUM_FREQUENCIES)[number];
/** The tax deduction a policy's premiums count toward. */
export const INSURANCE_TAX_TYPES = ["none", "life", "health", "parents_health", "pension"] as const;
export type InsuranceTaxType = (typeof INSURANCE_TAX_TYPES)[number];

/** Months between payments (0 = paid once). */
export const PREMIUM_MONTHS: Record<PremiumFrequency, number> = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, single: 0 };

/** The usual deduction for a kind of policy (life cover ≥ 10 years / endowment → life; health → health …). */
export function defaultTaxType(kind: InsuranceKind): InsuranceTaxType {
  switch (kind) {
    case "life": case "savings": return "life";
    case "health": case "critical_illness": return "health";
    case "pension": return "pension";
    default: return "none";
  }
}

export interface PolicyDates {
  premium: number;
  frequency: PremiumFrequency;
  /** first premium */
  startDate: string;
  /** years of premiums (null: until the cover ends, or for ever) */
  payYears: number | null;
  /** cover ends (null: no end date) */
  endDate: string | null;
}

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y: y!, m: m! - 1, d: d! };
};
/** `n` months after a date, keeping its day (clamped to the month's last day). */
function addMonthsISO(iso: string, n: number): string {
  const { y, m, d } = parse(iso);
  const last = new Date(y, m + n + 1, 0).getDate();
  const t = new Date(y, m + n, Math.min(d, last));
  return t.toLocaleDateString("sv-SE");
}

/** The date premiums stop (exclusive): the end of the paying years or of the cover, whichever is first. */
function paymentsEnd(p: PolicyDates): string | null {
  const byYears = p.payYears ? addMonthsISO(p.startDate, p.payYears * 12) : null;
  if (byYears && p.endDate) return byYears < p.endDate ? byYears : p.endDate;
  return byYears ?? p.endDate;
}

/** Every premium date in [from, to] (ISO, inclusive). */
export function premiumDates(p: PolicyDates, from: string, to: string): string[] {
  const step = PREMIUM_MONTHS[p.frequency];
  if (!step) return p.startDate >= from && p.startDate <= to ? [p.startDate] : [];
  const stop = paymentsEnd(p);
  const out: string[] = [];
  for (let k = 0; k < 2400; k++) {
    const d = addMonthsISO(p.startDate, k * step);
    if (d > to || (stop && d >= stop)) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** Premiums paid in a calendar year. */
export function premiumsInYear(p: PolicyDates, year: number): number {
  return round2(premiumDates(p, `${year}-01-01`, `${year}-12-31`).length * p.premium);
}

/** What the policy costs a year at its frequency (0 once premiums have stopped; single = 0). */
export function yearlyPremium(p: PolicyDates, today = new Date()): number {
  const step = PREMIUM_MONTHS[p.frequency];
  if (!step) return 0;
  return nextPremium(p, today) ? round2(p.premium * (12 / step)) : 0;
}

/** The next premium date on or after `today`, or null when no more are due. */
export function nextPremium(p: PolicyDates, today = new Date()): string | null {
  const from = today.toLocaleDateString("sv-SE");
  return premiumDates(p, from, addMonthsISO(from, 13))[0] ?? null;
}

/** Cover still running on `today`. */
export const policyActive = (p: Pick<PolicyDates, "endDate">, today = new Date()) =>
  !p.endDate || p.endDate >= today.toLocaleDateString("sv-SE");
