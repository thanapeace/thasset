import type { DepositKind } from "./advice";
import { round2 } from "./money";
import { bestRate, rateAt, type RateTiers } from "./rate-tiers";

/**
 * "Arrange my deposits": spread the money in the user's liquid accounts over the best products,
 * new and already held, for the most after-tax interest a year.
 *
 * - the emergency fund goes first, into liquid savings only (withdraw any time);
 * - the rest fills the best rates, fixed terms up to `maxLockMonths` included;
 * - tiered products are taken up to the balance where they pay best (Dime: 10,000 at 3%);
 * - fixed and tax-free deposits already held stay put (locked); tax-free products are a monthly
 *   plan, never part of the mix;
 * - products with opening conditions only when `includeConditional`;
 * - at most `maxNew` new accounts, chosen one at a time by how much each adds to the year's
 *   interest (so one big good account beats several tiny high-rate pockets), each adding ≥ `minGain`.
 */

export interface MixProduct {
  id: number;
  productType: DepositKind;
  termMonths: number | null;
  /** gross headline (best) rate, fraction */
  rate: number;
  tiers?: RateTiers | null;
  minDeposit?: number | null;
  maxDeposit?: number | null;
  /** needs something to open (buy insurance, salary account, …) */
  conditional: boolean;
}

export interface MixAccount {
  id: number;
  balance: number;
  /** gross effective rate, fraction */
  rate: number;
  type: string;
  taxFree: boolean;
}

export interface MixInput {
  accounts: MixAccount[];
  products: MixProduct[];
  /** tax on taxable interest (fixed deposits), fraction */
  interestTax: number;
  /** emergency fund to keep liquid */
  emergency: number;
  maxLockMonths?: number;
  includeConditional?: boolean;
  maxNew?: number;
  minGain?: number;
}

export interface MixPick { id: number; amount: number; netRate: number }

export interface MixResult {
  /** new products to open, with the amount for each */
  picks: MixPick[];
  /** held liquid accounts: what stays in each */
  keep: { id: number; amount: number }[];
  /** the liquid money arranged */
  pool: number;
}

const LIQUID_ACCOUNTS = new Set(["savings", "current", "ewallet", "cash"]);
const LIQUID_PRODUCTS: DepositKind[] = ["savings", "digital_savings"];

type Slice = {
  kind: "new" | "held";
  id: number;
  net: number;
  liquid: boolean;
  /** least that must go in (minimum deposit / start of the best tier) */
  min: number;
  cap: number;
  taken: number;
};

/** Where a product pays best: the amount range and the rate there. */
function bestWindow(p: MixProduct): { min: number; cap: number; gross: number } {
  const min = p.minDeposit ?? 0;
  const max = p.maxDeposit ?? Infinity;
  const t = p.tiers;
  if (!t?.tiers.length) return { min, cap: max, gross: p.rate };
  if (t.mode === "whole") {
    const top = Math.max(...t.tiers.map((x) => x.rate));
    // the widest tier at the top rate
    const tier = t.tiers.filter((x) => x.rate === top).sort((a, b) => (b.max ?? Infinity) - (a.max ?? Infinity))[0]!;
    return { min: Math.max(min, tier.min + (tier.minInclusive ? 0 : 1)), cap: Math.min(max, tier.max ?? Infinity), gross: top };
  }
  // progressive: stop at the edge with the best average
  const best = bestRate(p.rate, t);
  const edges = t.tiers.map((x) => x.max).filter((x): x is number => x !== null);
  const at = edges.find((e) => Math.abs(rateAt(p.rate, t, e) - best) < 1e-9);
  return { min, cap: Math.min(max, at ?? Infinity), gross: best };
}

export function recommendMix(input: MixInput): MixResult {
  const maxLock = input.maxLockMonths ?? 12;
  const maxNew = input.maxNew ?? 4;
  const minGain = input.minGain ?? 100;
  const tax = input.interestTax;
  const netOf = (gross: number, kind: string) => (kind === "fixed" || kind === "special_fixed" ? gross * (1 - tax) : gross);

  const liquidAccounts = input.accounts.filter((a) => LIQUID_ACCOUNTS.has(a.type) && a.balance > 0 && !a.taxFree);
  const pool = round2(liquidAccounts.reduce((s, a) => s + a.balance, 0));
  const emergency = Math.min(pool, Math.max(0, input.emergency));

  const held: Slice[] = liquidAccounts.map((a) => ({ kind: "held", id: a.id, net: a.rate, liquid: true, min: 0, cap: a.balance, taken: 0 }));
  const candidates: Slice[] = input.products
    .filter((p) => p.productType !== "tax_free" && (input.includeConditional || !p.conditional)
      && (LIQUID_PRODUCTS.includes(p.productType) || (p.termMonths ?? Infinity) <= maxLock))
    .map((p): Slice => {
      const w = bestWindow(p);
      return { kind: "new", id: p.id, net: netOf(w.gross, p.productType), liquid: LIQUID_PRODUCTS.includes(p.productType), min: w.min, cap: w.cap, taken: 0 };
    })
    .filter((s) => s.cap >= s.min && s.cap > 0 && s.min <= pool);

  /** fill the held accounts + `open` products, best rate first: the emergency fund into liquid ones only */
  const run = (open: Slice[]) => {
    const slices = [...held, ...open].map((s) => ({ ...s, taken: 0 })).sort((a, b) => b.net - a.net || (a.kind === "held" ? -1 : 1));
    const fill = (amount: number, liquidOnly: boolean) => {
      let left = amount;
      for (const s of slices) {
        if (left <= 0.005) break;
        if (liquidOnly && !s.liquid) continue;
        const put = Math.min(s.cap - s.taken, left);
        if (put <= 0 || (s.taken === 0 && put < s.min)) continue;
        s.taken += put;
        left -= put;
      }
      return left;
    };
    let rest = fill(emergency, true);
    rest = fill(pool - emergency + rest, false);
    // anything no slice could take stays in the held accounts
    for (const s of slices.filter((x) => x.kind === "held")) {
      if (rest <= 0.005) break;
      const put = Math.min(rest, s.cap - s.taken);
      s.taken += put;
      rest -= put;
    }
    return { slices, total: slices.reduce((t, s) => t + s.taken * s.net, 0) };
  };

  // open new accounts one at a time: each time the one that adds the most a year, while it adds ≥ minGain
  let open: Slice[] = [];
  let best = run(open);
  for (let k = 0; k < maxNew; k++) {
    let next: { add: Slice; r: ReturnType<typeof run> } | null = null;
    for (const c of candidates) {
      if (open.some((o) => o.id === c.id)) continue;
      const r = run([...open, c]);
      if (r.total - best.total >= minGain && (!next || r.total > next.r.total)) next = { add: c, r };
    }
    if (!next) break;
    open = [...open, next.add];
    best = next.r;
  }

  return {
    pool,
    picks: best.slices.filter((s) => s.kind === "new" && s.taken > 0).sort((a, b) => b.taken - a.taken)
      .map((s) => ({ id: s.id, amount: round2(s.taken), netRate: s.net })),
    keep: best.slices.filter((s) => s.kind === "held").map((s) => ({ id: s.id, amount: round2(s.taken) })),
  };
}
