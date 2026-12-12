import { monthInterest } from "./deposit";
import { round2 } from "./money";

/**
 * Thai credit card / cash-line interest (Bank of Thailand rules):
 * - credit card: ≤ 16%/yr, charged daily on the balance carried past the due date (no interest
 *   when the statement is paid in full) · minimum payment 8% of the balance (kept at 8% until the
 *   end of 2028, then 10%), at least a floor amount (banks use about 500 baht), or the whole balance
 * - personal loan / cash card line in a card: ≤ 25%/yr, charged daily from the day the money is
 *   drawn · minimum payment set by the bank (usually 3–5%, at least about 500 baht)
 * Caps change: check the BOT before relying on them.
 */
export const CARD_RATE_CAP = 0.16;
export const CASH_LINE_RATE_CAP = 0.25;
export const CARD_MIN_FLOOR = 500;
export const CASH_LINE_MIN_DEFAULT = 0.03;

/** Credit card minimum payment share for a year: 8% to the end of 2028, then 10%. */
export function cardMinPercent(year: number = new Date().getFullYear()): number {
  return year <= 2028 ? 0.08 : 0.1;
}

export interface PayoffPlan {
  /** interest for this month on today's balance (rate × days in the month / days in the year) */
  monthlyInterest: number;
  /** this month's minimum payment */
  minPayment: number;
  /** months to clear the balance paying only the minimum (null = never: the minimum doesn't cover interest) */
  months: number | null;
  /** interest paid along the way */
  totalInterest: number;
}


/**
 * Paying only the minimum each month: interest accrues daily at `annualRate`, the minimum is
 * `minPercent` of the balance (at least `floor`, or the whole balance when smaller).
 */
export function minimumPayoff(balance: number, annualRate: number, minPercent: number, floor = 0, start: Date = new Date()): PayoffPlan {
  // month i from `start`: its real length over its year's length (Feb 28/365, leap years 366)
  const monthly = (b: number, i = 0) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return monthInterest(b, annualRate, d.getFullYear(), d.getMonth() + 1);
  };
  const minimum = (b: number) => Math.min(b, Math.max(b * minPercent, floor));
  let b = Math.max(0, balance);
  if (b === 0) return { monthlyInterest: 0, minPayment: 0, months: 0, totalInterest: 0 };
  const first = { monthlyInterest: round2(monthly(b)), minPayment: round2(minimum(b)) };
  let months = 0;
  let total = 0;
  while (b > 0.005 && months < 600) {
    const interest = monthly(b, months);
    const pay = minimum(b + interest);
    if (pay <= interest) return { ...first, months: null, totalInterest: round2(total) };
    total += interest;
    b = b + interest - pay;
    months++;
  }
  return { ...first, months: b > 0.005 ? null : months, totalInterest: round2(total) };
}
