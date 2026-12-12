import { DEPOSIT_TAX, SAVINGS_TAX_FREE_INTEREST_CAP } from "./deposit";
import { round2 } from "./money";
import { rateAt, type RateTiers } from "./rate-tiers";
import { computeIncomeTax, defaultTaxProfile, PIT_BANDS } from "./tax";

/**
 * Personal deposit advice: where a user's cash earns the most after tax, from their own data
 * (balances, cash flow, estimated tax bracket) and the real rates on file.
 *
 * Thai rules used (individuals):
 * - Savings interest is tax-free while the year's total savings interest (all banks) is
 *   ≤ 20,000 THB; above that, all of it is taxed.
 * - Fixed-deposit interest: 15% withholding as final tax — or, filed with income, taxed at the
 *   personal marginal rate. So the effective rate is min(marginal, 15%).
 * - Tax-free fixed deposit (ฝากประจำปลอดภาษี): 24+ months, ≤ 25,000/month, ≤ 600,000 total.
 */

export const TAX_BRACKET_RATES = [...new Set(PIT_BANDS.map(([, r]) => r))];
export const TAX_FREE_FD_MONTHLY_CAP = 25_000;
export const TAX_FREE_FD_TOTAL_CAP = 600_000;

/** Marginal rate for a salaried person with only the standard deductions (an estimate). */
export function estimateMarginalRate(annualIncome: number): number {
  return computeIncomeTax(defaultTaxProfile(annualIncome)).marginalRate;
}

/** Effective tax on taxable deposit interest: withholding is final, unless filing is cheaper. */
export const interestTax = (marginal: number) => Math.min(marginal, DEPOSIT_TAX);

export type DepositKind = "savings" | "digital_savings" | "fixed" | "special_fixed" | "tax_free";
const LIQUID: DepositKind[] = ["savings", "digital_savings"];

export interface RateOption {
  id: number;
  institution: string;
  product: string;
  productType: DepositKind;
  termMonths: number | null;
  /** gross, fraction */
  rate: number;
  minDeposit?: number | null;
  maxDeposit?: number | null;
  /** balance tiers: the rate then depends on the amount (`rate` = the best one) */
  tiers?: RateTiers | null;
}

/** A product's gross rate for `amount` (its tier), or its headline rate with no amount. */
export const grossAt = (o: RateOption, amount = 0) => rateAt(o.rate, o.tiers, amount);

export interface HeldAccount {
  balance: number;
  /** gross, fraction */
  rate: number;
  /** savings | fixed | tax_free | current | ewallet | cash | … */
  type: string;
  taxFree: boolean;
}

export interface CurrentInterest<A extends HeldAccount = HeldAccount> {
  /** deposit-type accounts with money in them, each with its interest a year */
  rows: (A & { gross: number; net: number; taxed: boolean })[];
  cash: number;
  grossYearly: number;
  netYearly: number;
  /** savings interest a year (not tax-free accounts), against the 20,000 exemption */
  savingsInterest: number;
  savingsCapHit: boolean;
}

/**
 * What the user's deposits earn now, after tax: tax-free accounts pay no tax; savings interest
 * is exempt while the total stays under 20,000 a year (over it, all of it is taxed); fixed and
 * other deposits pay `interestTax`.
 */
export function currentInterest<A extends HeldAccount>(accounts: A[], interestTax: number): CurrentInterest<A> {
  const held = accounts.filter((a) => CASH_TYPES.has(a.type) && a.balance > 0);
  const savingsInterest = round2(held.filter((a) => !a.taxFree && a.type === "savings").reduce((s, a) => s + a.balance * a.rate, 0));
  const savingsCapHit = savingsInterest > SAVINGS_TAX_FREE_INTEREST_CAP;
  const rows = held.map((a) => {
    const gross = a.balance * a.rate;
    const taxed = !(a.taxFree || a.type === "tax_free") && (a.type !== "savings" || savingsCapHit);
    return { ...a, gross: round2(gross), net: round2(taxed ? gross * (1 - interestTax) : gross), taxed };
  });
  return {
    rows,
    cash: round2(held.reduce((s, a) => s + a.balance, 0)),
    grossYearly: round2(rows.reduce((s, r) => s + r.gross, 0)),
    netYearly: round2(rows.reduce((s, r) => s + r.net, 0)),
    savingsInterest,
    savingsCapHit,
  };
}

export interface AdviceInput {
  accounts: HeldAccount[];
  /** monthly averages from recent transactions */
  monthlyIncome: number;
  monthlyExpense: number;
  /** override for the estimated marginal tax rate */
  marginalRate?: number | null;
  rates: RateOption[];
  emergencyMonths?: number;
  /** longest lock-up suggested for spare cash */
  maxLockMonths?: number;
}

export interface Pick {
  option: RateOption;
  amount: number;
  /** after-tax rate for this user */
  netRate: number;
  yearlyNet: number;
}

export interface Advice {
  marginalRate: number;
  marginalEstimated: boolean;
  interestTax: number;
  /** cash in deposit-type accounts (excludes brokerage) */
  cash: number;
  currentYearlyNet: number;
  emergencyTarget: number;
  /** emergency money: the best savings account */
  emergency: Pick | null;
  /** money beyond the emergency fund: best of savings / fixed up to maxLockMonths */
  spare: Pick | null;
  /** monthly surplus into a tax-free fixed deposit (or best savings when none is on file) */
  monthly: (Pick & { monthlyAmount: number; months: number }) | null;
  plannedYearlyNet: number;
  /** savings interest in the plan would pass the 20,000 tax-free cap */
  savingsCapHit: boolean;
  /** best after-tax option per term, for the summary tiles */
  bestByTerm: { termMonths: number | null; pick: { option: RateOption; netRate: number } | null }[];
}

const CASH_TYPES = new Set(["savings", "fixed", "tax_free", "current", "ewallet", "cash"]);
const fits = (o: RateOption, amount: number) =>
  (!o.minDeposit || amount >= o.minDeposit) && (!o.maxDeposit || amount <= o.maxDeposit);

export function adviseDeposits(input: AdviceInput): Advice {
  const emergencyMonths = input.emergencyMonths ?? 6;
  const maxLock = input.maxLockMonths ?? 12;
  const marginalEstimated = input.marginalRate == null;
  const marginalRate = input.marginalRate ?? estimateMarginalRate(input.monthlyIncome * 12);
  const tax = interestTax(marginalRate);

  const now = currentInterest(input.accounts, tax);
  const held = now.rows;
  const cash = now.cash;
  const currentYearlyNet = now.netYearly;

  /** after-tax rate assuming savings stay under the cap (checked on the whole plan below) */
  // tiered products are compared at the amount going in
  const net = (o: RateOption, amount = 0) => {
    const g = grossAt(o, amount);
    return o.productType === "tax_free" || LIQUID.includes(o.productType) ? g : g * (1 - tax);
  };
  const best = (list: RateOption[], amount = 0) =>
    list.filter((o) => fits(o, amount)).sort((a, b) => net(b, amount) - net(a, amount))[0] ?? null;

  const liquid = input.rates.filter((o) => LIQUID.includes(o.productType));
  const lockable = input.rates.filter((o) =>
    LIQUID.includes(o.productType) || ((o.productType === "fixed" || o.productType === "special_fixed") && (o.termMonths ?? 0) <= maxLock));

  const emergencyTarget = round2(Math.max(0, input.monthlyExpense) * emergencyMonths);
  const emergencyAmount = Math.min(cash, emergencyTarget);
  const spareAmount = round2(cash - emergencyAmount);

  const pick = (option: RateOption | null, amount: number): Pick | null =>
    option && amount > 0 ? { option, amount: round2(amount), netRate: net(option, amount), yearlyNet: round2(amount * net(option, amount)) } : null;

  const emergency = pick(best(liquid, emergencyAmount), emergencyAmount);
  let spare = pick(best(lockable, spareAmount), spareAmount);

  // monthly surplus -> tax-free FD (room left under the 600k cap), else best savings
  const surplus = Math.max(0, input.monthlyIncome - input.monthlyExpense);
  const heldTaxFree = held.filter((a) => a.type === "tax_free").reduce((s, a) => s + a.balance, 0);
  // the law allows one tax-free fixed deposit account per person (across all banks): with one
  // already open, never suggest opening another; the surplus goes to the best savings instead
  const hasTaxFree = input.accounts.some((a) => a.type === "tax_free");
  const taxFree = hasTaxFree ? null : best(input.rates.filter((o) => o.productType === "tax_free" && (o.termMonths ?? 24) >= 24));
  let monthly: Advice["monthly"] = null;
  if (surplus > 0) {
    const room = Math.max(0, TAX_FREE_FD_TOTAL_CAP - heldTaxFree);
    const months = taxFree?.termMonths ?? 24;
    const monthlyAmount = round2(taxFree ? Math.min(surplus, TAX_FREE_FD_MONTHLY_CAP, room / months) : surplus);
    const option = monthlyAmount > 0 ? taxFree ?? best(liquid, monthlyAmount * 12) : best(liquid, monthlyAmount * 12);
    // a year of contributions, average half a year invested
    if (option && monthlyAmount > 0) {
      const amount = monthlyAmount * 12;
      monthly = { option, amount, netRate: net(option, amount), yearlyNet: round2(amount * net(option, amount) * 0.5), monthlyAmount, months };
    }
  }

  // the 20,000 savings cliff: if the plan's savings interest passes it, savings are taxed
  const planned = [emergency, spare, monthly].filter((p): p is Pick => p !== null);
  const savingsInterest = planned.filter((p) => LIQUID.includes(p.option.productType)).reduce((s, p) => s + p.amount * grossAt(p.option, p.amount), 0);
  const savingsCapHit = savingsInterest > SAVINGS_TAX_FREE_INTEREST_CAP;
  if (savingsCapHit) {
    const taxed = (p: Pick | null) =>
      p && LIQUID.includes(p.option.productType)
        ? { ...p, netRate: grossAt(p.option, p.amount) * (1 - tax), yearlyNet: round2(p.yearlyNet * (1 - tax)) }
        : p;
    // re-pick spare cash with savings taxed: a fixed deposit may now win
    const taxedNet = (o: RateOption) => (LIQUID.includes(o.productType) ? grossAt(o, spareAmount) * (1 - tax) : net(o, spareAmount));
    const alt = lockable.filter((o) => fits(o, spareAmount)).sort((a, b) => taxedNet(b) - taxedNet(a))[0] ?? null;
    spare = alt && spareAmount > 0 ? { option: alt, amount: spareAmount, netRate: taxedNet(alt), yearlyNet: round2(spareAmount * taxedNet(alt)) } : null;
    return finish(taxed(emergency), spare, monthly && (taxed(monthly) as Advice["monthly"]));
  }
  return finish(emergency, spare, monthly);

  function finish(e: Pick | null, s: Pick | null, m: Advice["monthly"]): Advice {
    const bestByTerm = [null, 3, 6, 12, 24, 36].map((termMonths) => {
      const list = input.rates.filter((o) => (termMonths === null ? LIQUID.includes(o.productType) : o.termMonths === termMonths));
      const o = best(list);
      return { termMonths, pick: o ? { option: o, netRate: net(o) } : null };
    });
    return {
      marginalRate, marginalEstimated, interestTax: tax, cash, currentYearlyNet, emergencyTarget,
      emergency: e, spare: s, monthly: m,
      plannedYearlyNet: round2((e?.yearlyNet ?? 0) + (s?.yearlyNet ?? 0)),
      savingsCapHit, bestByTerm,
    };
  }
}

/* ---------- per-rate suggestion against the user's own accounts ---------- */

export interface OwnAccount {
  id: number;
  name: string;
  institutionId: number | null;
  /** savings | fixed | tax_free | current | ewallet | cash | brokerage | other */
  type: string;
  balance: number;
  /** gross, fraction */
  rate: number;
}

export type RateSuggestion =
  | { kind: "yours"; account: string }
  | { kind: "move"; account: string; amount: number; gain: number; netRate: number; accountNetRate: number }
  | null;

/** Accounts each kind of product can take money from. */
const COMPARABLE: Record<DepositKind, string[]> = {
  savings: ["savings", "current", "ewallet", "cash"],
  digital_savings: ["savings", "current", "ewallet", "cash"],
  fixed: ["fixed", "savings"],
  special_fixed: ["fixed", "savings"],
  tax_free: [], // a monthly plan, not somewhere to move a balance
};

/**
 * For one rate: "you already have this" (same bank, same kind of account), or the move from one of
 * the user's accounts that gains the most after-tax interest a year (balance capped by the product's
 * limits). `interestTax` = the user's tax on taxable interest; `savingsTaxed` = their savings interest
 * passes the 20,000 cap. Gains under `minGain` a year are not worth suggesting.
 */
export function rateSuggestion(
  o: RateOption & { institutionId: number },
  accounts: OwnAccount[],
  interestTax: number,
  savingsTaxed = false,
  minGain = 100,
): RateSuggestion {
  const liquid = LIQUID.includes(o.productType);
  const netOf = (gross: number, type: string) =>
    type === "tax_free" ? gross : type === "fixed" ? gross * (1 - interestTax) : savingsTaxed ? gross * (1 - interestTax) : gross;
  // the product's after-tax rate for the amount moved (tiered products pay by balance)
  const optionNet = (amount: number) => {
    const g = grossAt(o, amount);
    return o.productType === "tax_free" ? g : liquid ? netOf(g, "savings") : g * (1 - interestTax);
  };

  const own = accounts.find((a) => a.institutionId === o.institutionId && (liquid ? a.type === "savings" : a.type === "fixed") && a.balance > 0);
  if (own && Math.abs(own.rate - grossAt(o, own.balance)) < 1e-6) return { kind: "yours", account: own.name };

  let best: RateSuggestion = null;
  for (const a of accounts) {
    if (a.balance <= 0 || !COMPARABLE[o.productType].includes(a.type)) continue;
    const amount = Math.min(a.balance, o.maxDeposit ?? Infinity);
    if (o.minDeposit && amount < o.minDeposit) continue;
    const accountNetRate = netOf(a.rate, a.type);
    const gain = round2(amount * (optionNet(amount) - accountNetRate));
    if (gain >= minGain && (!best || best.kind !== "move" || gain > best.gain)) {
      best = { kind: "move", account: a.name, amount: round2(amount), gain, netRate: optionNet(amount), accountNetRate };
    }
  }
  return best;
}
