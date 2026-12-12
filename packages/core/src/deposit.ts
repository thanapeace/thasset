/* ---------- daily interest (how Thai banks compute it) ---------- */

export const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y: number) => (isLeapYear(y) ? 366 : 365);
export const daysInMonth = (y: number, month: number) => new Date(Date.UTC(y, month, 0)).getUTCDate();

/**
 * Bank formula: interest = end-of-day balance × annual rate × days / days in that year (365 or 366).
 * `annualRate` is a fraction (1.5% = 0.015).
 */
export function dailyInterest(balance: number, annualRate: number, days: number, year: number): number {
  return (balance * annualRate * days) / daysInYear(year);
}

/** Interest on a steady balance over one calendar month (`month` 1–12). */
export function monthInterest(balance: number, annualRate: number, year: number, month: number): number {
  return dailyInterest(balance, annualRate, daysInMonth(year, month), year);
}

/**
 * Interest on a steady balance from `from` (inclusive) to `to` (exclusive), ISO dates;
 * days in each calendar year are divided by that year's length.
 */
export function interestBetween(balance: number, annualRate: number, from: string, to: string): number {
  const day = 86_400_000;
  let a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  let total = 0;
  while (a < b) {
    const y = new Date(a).getUTCFullYear();
    const end = Math.min(b, Date.UTC(y + 1, 0, 1));
    total += dailyInterest(balance, annualRate, Math.round((end - a) / day), y);
    a = end;
  }
  return total;
}

/** Thai withholding tax on deposit interest. */
export const DEPOSIT_TAX = 0.15;

/**
 * Monthly recurring deposit (paid at the start of each month), compounding monthly
 * on the after-tax rate — the same model as the spreadsheet.
 */
export function recurringDepositFV(monthly: number, annualNetRate: number, months: number): number {
  if (months <= 0 || monthly <= 0) return 0;
  const r = annualNetRate / 12;
  if (r === 0) return monthly * months;
  return monthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
}

/**
 * Tax-free recurring accounts must be closed at maturity: value of `rounds`
 * back-to-back rounds, capped by the months left before retirement. Money is paid
 * out at each maturity and does not compound across rounds.
 */
export function recurringRoundsValue(
  monthly: number,
  annualNetRate: number,
  termMonths: number,
  rounds: number,
  monthsToRetire: number,
): { roundsUsed: number; value: number; maxRounds: number } {
  const maxRounds = termMonths > 0 ? Math.floor(monthsToRetire / termMonths) : 0;
  const roundsUsed = Math.max(0, Math.min(rounds, maxRounds));
  return { roundsUsed, maxRounds, value: roundsUsed * recurringDepositFV(monthly, annualNetRate, termMonths) };
}

export function netRate(grossRate: number, taxFree: boolean): number {
  return taxFree ? grossRate : grossRate * (1 - DEPOSIT_TAX);
}

/** Thai rule: tax-free savings interest up to 20,000 THB/year per person. */
export const SAVINGS_TAX_FREE_INTEREST_CAP = 20_000;
