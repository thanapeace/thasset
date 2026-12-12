"use client";

import { useMemo } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { Input, Select } from "@/components/Field";
import { currentInterest, rateAt, SAVINGS_TAX_FREE_INTEREST_CAP, type RateTiers } from "@thasset/core";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { usePicks } from "@/containers/deposit-rates/PickBox";
import { depositRatesMessages } from "@/containers/deposit-rates/messages";
import { useMessages } from "@/i18n/client";

export interface SimProduct {
  id: number;
  institution: string;
  product: string;
  productType: string;
  termMonths: number | null;
  rate: number;
  /** balance tiers: the rate follows the amount */
  tiers: RateTiers | null;
  minDeposit: number | null;
  maxDeposit: number | null;
  /** from the row's suggestion: how much to move, and from which account */
  defaultAmount: number;
  /** suggested source account id; null = the simulator picks the lowest-rate account with room */
  defaultFrom: string | null;
}

export interface SimAccount {
  id: number;
  name: string;
  balance: number;
  rate: number;
  type: string;
  taxFree: boolean;
}

/** product kind → the account kind it becomes once opened */
const ACCOUNT_TYPE: Record<string, string> = {
  savings: "savings", digital_savings: "savings", fixed: "fixed", special_fixed: "fixed", tax_free: "tax_free",
};

/** accounts money can be withdrawn from any time (taken first, lowest rate first) */
const WITHDRAWABLE = new Set(["savings", "current", "ewallet", "cash"]);

type Plan = { amount: string; from: string }; // from: account id ("" only when there are no accounts)

/**
 * "What if I open these": the picked products with an amount and where the money comes from,
 * and the user's after-tax interest a year before and after (same tax rules as the summary:
 * savings exempt under 20,000 a year in total, fixed taxed, tax-free not).
 */
export function Simulator({ products, accounts, interestTax, mix = false }: {
  products: SimProduct[];
  /** showing the recommended set (from the "recommend" button) */
  mix?: boolean;
  accounts: SimAccount[];
  interestTax: number;
}) {
  const t = useMessages(depositRatesMessages).sim;
  const { picks, set, pending } = usePicks();
  // react-hook-form holds each picked product's amount ("a<id>") and source account ("f<id>")
  const form = useForm<Record<string, string>>({ mode: "onChange" });
  const plans = form.watch();
  // money moves only from accounts that exist (with a balance); "new money" only when there are none
  const sources = useMemo(() => accounts.filter((a) => a.balance > 0), [accounts]);
  // default source per product: the suggested account, else the lowest-rate withdrawable account with
  // room for the amount (fixed / tax-free last), else the one with the most left
  const defaultFrom = useMemo(() => {
    const room = new Map(sources.map((a) => [a.id, a.balance]));
    const easy = (a: SimAccount) => (WITHDRAWABLE.has(a.type) && !a.taxFree ? 0 : 1);
    const order = [...sources].sort((a, b) => easy(a) - easy(b) || a.rate - b.rate);
    const out = new Map<number, string>();
    for (const p of products) {
      const amount = Math.max(0, p.defaultAmount);
      const pick = sources.find((a) => String(a.id) === p.defaultFrom)
        ?? order.find((a) => (room.get(a.id) ?? 0) >= amount)
        ?? [...order].sort((a, b) => (room.get(b.id) ?? 0) - (room.get(a.id) ?? 0))[0];
      if (pick) room.set(pick.id, (room.get(pick.id) ?? 0) - amount);
      out.set(p.id, pick ? String(pick.id) : "");
    }
    return out;
  }, [products, sources]);
  const initialPlan = (p: SimProduct): Plan => ({ amount: String(Math.round(p.defaultAmount)), from: defaultFrom.get(p.id) ?? "" });
  const plan = (p: SimProduct): Plan => ({ amount: plans[`a${p.id}`] ?? initialPlan(p).amount, from: plans[`f${p.id}`] ?? initialPlan(p).from });

  // recomputed on every change (cheap); watch() re-renders this on each keystroke
  const result = (() => {
    const amountOf = (p: SimProduct) => Math.max(0, Number(plan(p).amount) || 0);
    const before = currentInterest(accounts, interestTax);
    // take each move out of its source account
    const taken = new Map<number, number>();
    for (const p of products) {
      const src = Number(plan(p).from);
      if (src) taken.set(src, (taken.get(src) ?? 0) + amountOf(p));
    }
    const after = currentInterest([
      ...accounts.map((a) => ({ ...a, key: `a${a.id}`, balance: Math.max(0, a.balance - (taken.get(a.id) ?? 0)) })),
      ...products.map((p) => ({
        key: `p${p.id}`, balance: amountOf(p), rate: rateAt(p.rate, p.tiers, amountOf(p)),
        type: ACCOUNT_TYPE[p.productType] ?? "savings", taxFree: p.productType === "tax_free",
      })),
    ], interestTax);
    const netOf = (key: string) => after.rows.find((r) => r.key === key)?.net ?? 0;
    const over = accounts.filter((a) => (taken.get(a.id) ?? 0) > a.balance + 0.005).map((a) => ({ name: a.name, moving: taken.get(a.id)!, balance: a.balance }));
    return { before, after, netOf, over, amountOf };
  })();

  if (!products.length) return null;
  const diff = result.after.netYearly - result.before.netYearly;
  const hasTaxFree = accounts.some((a) => a.type === "tax_free");
  const taxFreePicks = products.filter((p) => p.productType === "tax_free").length;

  return (
    <FormProvider {...form}>
    <section id="simulate" className="card card-pad mb-4" aria-busy={pending}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{mix ? t.mixTitle(products.length) : t.title(products.length)}</h2>
          {mix ? <p className="hint">{t.mixNote}</p> : null}
        </div>
        <button type="button" className="btn-sm" onClick={() => set([])}>{t.clear}</button>
      </div>

      <ul className="divide-y divide-line rounded-xl border border-line">
        {products.map((p) => {
          const amount = result.amountOf(p);
          const below = p.minDeposit !== null && amount > 0 && amount < p.minDeposit;
          const above = p.maxDeposit !== null && amount > p.maxDeposit;
          return (
            <li key={p.id} className="grid gap-3 px-3 py-3 md:grid-cols-[minmax(0,1fr)_9rem_12rem_7rem_auto] md:items-center">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium" title={p.product}>{p.product}</div>
                <div className="hint">{p.institution}{p.termMonths ? ` · ${t.months(p.termMonths)}` : ""} · <Pct value={rateAt(p.rate, p.tiers, amount)} digits={3} />{p.tiers ? <span className="ml-1 text-ink-3">({t.tiered})</span> : null}</div>
                {below ? <div className="text-xs text-warn">{t.belowMin(p.minDeposit!.toLocaleString())}</div> : null}
                {above ? <div className="text-xs text-warn">{t.aboveMax(p.maxDeposit!.toLocaleString())}</div> : null}
              </div>
              <label className="block">
                <span className="hint">{t.amount}</span>
                <Input className="input num" name={`a${p.id}`} inputMode="decimal" defaultValue={initialPlan(p).amount} pattern="[0-9]+(\.[0-9]+)?" />
              </label>
              <label className="block">
                <span className="hint">{t.from}</span>
                <Select className="input" name={`f${p.id}`} defaultValue={initialPlan(p).from}>
                  {sources.length ? null : <option value="">{t.newMoney}</option>}
                  {sources.map((a) => <option key={a.id} value={a.id}>{a.name} · {Math.round(a.balance).toLocaleString()}</option>)}
                </Select>
              </label>
              <div className="text-right">
                <span className="font-semibold"><DisplayMoney value={result.netOf(`p${p.id}`)} digits={0} /></span><span className="text-xs text-ink-2">{t.perYear}</span>
              </div>
              <button type="button" className="icon-btn justify-self-end" aria-label={t.remove} title={t.remove}
                onClick={() => set(picks.filter((x) => x !== String(p.id)))}>✕</button>
            </li>
          );
        })}
      </ul>

      {result.over.map((o) => (
        <p key={o.name} className="mt-2 text-sm text-neg">{t.overdraw(o.name, Math.round(o.moving).toLocaleString(), Math.round(o.balance).toLocaleString())}</p>
      ))}
      {taxFreePicks > 1 || (hasTaxFree && taxFreePicks) ? <p className="mt-2 text-sm text-warn">{t.taxFreeOne}</p> : null}

      <div className="mt-4 grid-fluid-3">
        <div className="tile"><div className="hint">{t.before}</div><div className="text-lg font-semibold"><DisplayMoney value={result.before.netYearly} digits={0} /><span className="text-sm font-normal text-ink-2">{t.perYear}</span></div></div>
        <div className="tile"><div className="hint">{t.after}</div><div className="text-lg font-semibold"><DisplayMoney value={result.after.netYearly} digits={0} /><span className="text-sm font-normal text-ink-2">{t.perYear}</span></div></div>
        <div className="tile"><div className="hint">{t.diff}</div><div className="text-lg font-semibold"><DisplayMoney value={diff} digits={0} signed /><span className="text-sm font-normal text-ink-2">{t.perYear}</span></div></div>
      </div>
      {result.after.savingsCapHit && !result.before.savingsCapHit
        ? <p className="mt-2 text-sm text-warn">{t.capHit(SAVINGS_TAX_FREE_INTEREST_CAP.toLocaleString())}</p> : null}
      <p className="mt-2 hint">{t.note}</p>
    </section>
    </FormProvider>
  );
}
