import { round2 } from "./money";

export type InterestMethod = "reducing" | "flat";

export interface LoanInput {
  principal: number;
  /** Annual rate as a fraction: 0.06 = 6% */
  annualRate: number;
  termMonths: number;
  method: InterestMethod;
  /** Real installment if known; overrides the computed one. */
  paymentOverride?: number | null;
  firstPaymentDate: Date | null;
}

/** Standard amortising payment (PMT). */
export function pmt(monthlyRate: number, n: number, principal: number): number {
  if (n <= 0) return 0;
  if (monthlyRate === 0) return principal / n;
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -n));
}

/** Present value of `n` remaining payments. */
export function pv(monthlyRate: number, n: number, payment: number): number {
  if (n <= 0) return 0;
  if (monthlyRate === 0) return payment * n;
  return (payment * (1 - Math.pow(1 + monthlyRate, -n))) / monthlyRate;
}

export function monthlyPayment(l: LoanInput): number {
  if (l.principal <= 0 || l.termMonths <= 0) return 0;
  if (l.paymentOverride && l.paymentOverride > 0) return l.paymentOverride;
  if (l.method === "flat") {
    return (l.principal * (1 + l.annualRate * (l.termMonths / 12))) / l.termMonths;
  }
  return pmt(l.annualRate / 12, l.termMonths, l.principal);
}

/** Payments made up to and including `today`; the first payment falls on firstPaymentDate. */
export function paymentsMade(first: Date | null, termMonths: number, today: Date): number {
  if (!first) return 0;
  let n =
    (today.getFullYear() - first.getFullYear()) * 12 +
    (today.getMonth() - first.getMonth()) +
    (today.getDate() >= first.getDate() ? 1 : 0);
  if (n < 0) n = 0;
  return Math.min(termMonths, n);
}

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), lastDay));
  return r;
}

export interface LoanStatus {
  payment: number;
  paid: number;
  remaining: number;
  /** Outstanding principal (reducing: PV of remaining payments; flat: straight-line). */
  balance: number;
  totalInterest: number;
  remainingInterest: number;
  lastPaymentDate: Date | null;
  done: boolean;
}

export function loanStatus(l: LoanInput, today = new Date()): LoanStatus {
  const payment = monthlyPayment(l);
  const paid = paymentsMade(l.firstPaymentDate, l.termMonths, today);
  const remaining = Math.max(0, l.termMonths - paid);
  let balance = 0;
  if (remaining > 0) {
    balance =
      l.method === "flat"
        ? (l.principal * remaining) / l.termMonths
        : pv(l.annualRate / 12, remaining, payment);
  }
  const totalInterest = Math.max(0, payment * l.termMonths - l.principal);
  const remainingInterest = Math.max(0, payment * remaining - balance);
  return {
    payment: round2(payment),
    paid,
    remaining,
    balance: round2(balance),
    totalInterest: round2(totalInterest),
    remainingInterest: round2(remainingInterest),
    lastPaymentDate: l.firstPaymentDate ? addMonths(l.firstPaymentDate, l.termMonths - 1) : null,
    done: l.firstPaymentDate !== null && remaining === 0,
  };
}

/** Number of payments of a loan that fall in projection year `y` (0 = the next 12 months). */
export function paymentsInYear(remaining: number, y: number): number {
  return Math.max(0, Math.min(12, remaining - 12 * y));
}

/** Monthly installment still due at the start of each year from now (index 0 = now). */
export function installmentsByYear(ls: { status: { remaining: number; payment: number } }[], years: number): number[] {
  const out: number[] = [];
  for (let y = 0; y <= years; y++) {
    out.push(ls.reduce((s, l) => s + (l.status.remaining > 12 * y ? l.status.payment : 0), 0));
  }
  return out;
}
