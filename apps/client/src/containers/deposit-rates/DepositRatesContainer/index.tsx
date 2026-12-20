import Link from "next/link";
import { FilterForm } from "@/components/FilterForm";
import { adviseDeposits, currentInterest, recommendMix, grossAt, tierRange, type RateTier, daysInMonth, daysInYear, SAVINGS_TAX_FREE_INTEREST_CAP, type DepositKind, type RateOption, rateSuggestion } from "@thasset/core";
import type { AccountRow, CashflowMonth, Institution, Me, RateDetails, RateRow, TaxSummary } from "@thasset/shared";
import { DeleteButton } from "@/components/DeleteButton";
import { Pct } from "@/components/Money";
import { DisplayMoney } from "@/components/DisplayMoney";
import { LoadMore } from "@/components/LoadMore";
import { Drawer } from "@/components/Drawer";
import { todayISO } from "@/utils/date";
import { RateDetailPanel } from "@/containers/deposit-rates/RateDetailPanel";
import { PickBox } from "@/containers/deposit-rates/PickBox";
import { Simulator, type SimProduct } from "@/containers/deposit-rates/Simulator";
import { parseSort, SortHeader, sortRows, type SortDir } from "@/components/SortHeader";
import { BankDot, Empty, PageHeader, Section } from "@/components/ui";
import { GradientBar } from "@/components/charts";
import { LABELS } from "@/constants/labels";
import { RatesTabs } from "@/containers/deposit-rates/RatesTabs";
import { deleteRate } from "@/app/api/deposit-rates/actions/deposit-rate.action";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { RateImport } from "@/containers/deposit-rates/RateImport";
import { depositRatesMessages } from "@/containers/deposit-rates/messages";
import { common, formatDate } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { tidyConditions } from "@/libs/rate-conditions";
import { Input, Select } from "@/components/Field";

const SORT_KEYS = ["bank", "product", "term", "rate", "net", "min", "gain", "date"] as const;
const EMERGENCY_MONTHS = 6;
/** BOT Financial Consumer Protection Center: every bank's deposit products (website only, no API). */
const MAX_LOCK_MONTHS = 12;

type Search = { view?: string; nocond?: string; pick?: string; amt?: string; src?: string; mix?: string; mixcond?: string; type?: string; term?: string; detail?: string; bank?: string; sort?: string; dir?: string; n?: string };
/** rows per scroll step */
const PAGE = 50;

/** Average monthly income/expense: finished months with activity (the current month only if nothing else). */
function monthlyAverages(cf: CashflowMonth[]) {
  const thisMonth = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  const active = cf.filter((m) => m.income || m.expense);
  const done = active.filter((m) => m.month < thisMonth);
  const use = done.length ? done : active;
  const n = Math.max(1, use.length);
  return { income: use.reduce((s, m) => s + m.income, 0) / n, expense: use.reduce((s, m) => s + m.expense, 0) / n };
}

export async function DepositRatesContainer({ sp }: { sp: Search }) {
  const locale = await getLocale();
  const [t, c, labels] = await Promise.all([getMessages(depositRatesMessages), getMessages(common), getMessages(LABELS)]);
  const TYPE = t.type;
  // product types: several can be picked (?type=savings,fixed); none = all
  const types = [...new Set((sp.type ?? "").split(",").filter((k) => TYPE[k]))];
  const filtered = Boolean(types.length || sp.term || sp.bank);
  const detailId = Number(sp.detail) || null;
  const [fetched, all, inst, me, accounts, cashflow, tax, detail] = await Promise.all([
    api.get<RateRow[]>(API.RATES.LIST({ type: types.length === 1 ? types[0] : undefined, term: sp.term, bank: sp.bank })),
    filtered ? api.get<RateRow[]>(API.RATES.LIST()) : null,
    api.get<Institution[]>(API.INSTITUTIONS.ROOT),
    api.get<Me>(API.AUTH.ME),
    api.get<AccountRow[]>(API.ACCOUNTS.LIST()),
    api.get<CashflowMonth[]>(API.TRANSACTIONS.CASHFLOW(6)),
    api.get<TaxSummary>(API.TAX),
    detailId ? api.get<RateDetails>(API.RATES.DETAILS(detailId)).catch(() => null) : null,
  ]);
  const listed = types.length > 1 ? fetched.filter((r) => types.includes(r.productType)) : fetched;

  // products whose account-opening window has passed can't be opened any more: never suggest them
  const today = todayISO();
  const closed = (r: RateRow) => r.openUntil !== null && r.openUntil < today;
  // personal advice from the user's own balances, cash flow and tax bracket
  const avg = monthlyAverages(cashflow);
  const options: RateOption[] = (all ?? listed).filter((r) => !closed(r)).map((r) => ({
    id: r.id, institution: r.institution.nameTh, product: r.product, productType: r.productType as DepositKind,
    termMonths: r.termMonths, rate: Number(r.rate), tiers: r.tiers,
    minDeposit: r.minDeposit ? Number(r.minDeposit) : null, maxDeposit: r.maxDeposit ? Number(r.maxDeposit) : null,
  }));
  const advice = adviseDeposits({
    accounts: accounts.map((a) => ({ balance: a.balance, rate: a.rate, type: a.type, taxFree: a.taxFree })),
    monthlyIncome: avg.income, monthlyExpense: avg.expense, marginalRate: tax.result.marginalRate, rates: options,
    emergencyMonths: EMERGENCY_MONTHS, maxLockMonths: MAX_LOCK_MONTHS,
  });
  // what the user's deposits earn now (same tax rules as the advice). Tax-free fixed deposits are left
  // out: they pay only at maturity, and breaking one early forfeits the tax-free interest
  const taxFreeFixed = accounts.filter((x) => x.type === "tax_free" && x.balance > 0);
  const taxFreeFixedTotal = taxFreeFixed.reduce((s, x) => s + x.balance, 0);
  const now = currentInterest(accounts.filter((x) => x.type !== "tax_free"), advice.interestTax);
  const nowRows = [...now.rows].sort((x, y) => y.balance - x.balance);
  // banks accrue daily: this month = yearly × days in the month / days in the year (365 or 366)
  const [thisYear, thisMonthNo] = today.split("-").map(Number) as [number, number];
  const monthDays = daysInMonth(thisYear, thisMonthNo);
  const thisMonth = (now.netYearly * monthDays) / daysInYear(thisYear);
  /** the amount a row is judged at: what the suggestion would move, else the headline (best) rate */
  const amountFor = (r: RateRow) => {
    const s = suggestions.get(r.id);
    return s?.kind === "move" ? s.amount : 0;
  };
  /** this user's after-tax rate for a row (tiered products: at the amount they'd move) */
  const userNet = (r: RateRow) => {
    const rate = grossAt({ rate: Number(r.rate), tiers: r.tiers } as Parameters<typeof grossAt>[0], amountFor(r));
    if (r.productType === "tax_free") return rate;
    if (r.productType === "savings" || r.productType === "digital_savings") return advice.savingsCapHit ? rate * (1 - advice.interestTax) : rate;
    return rate * (1 - advice.interestTax);
  };
  const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
  // the "suggestion" column: compared with the deposits in the user's own bank accounts
  const own = accounts.map((x) => ({ id: x.id, name: x.name, institutionId: x.institutionId, type: x.type, balance: x.balance, rate: x.rate }));
  // products the user already holds: an account linked to the product (rateId), or the same
  // product at the same bank under another term / class
  const allRows = all ?? listed;
  const linked = new Map(accounts.filter((x) => x.rateId).map((x) => [x.rateId!, x.name]));
  const productKey = (r: RateRow) => `${r.institutionId}|${r.product.trim().toLowerCase()}`;
  const heldProducts = new Map(allRows.filter((r) => linked.has(r.id)).map((r) => [productKey(r), linked.get(r.id)!]));
  const heldBy = (r: RateRow) => linked.get(r.id) ?? heldProducts.get(productKey(r)) ?? null;
  const suggestions = new Map(listed.filter((r) => !closed(r)).map((r) => {
    const holder = heldBy(r);
    return [r.id, holder ? { kind: "yours" as const, account: holder } : rateSuggestion({
    id: r.id, institution: r.institution.nameTh, institutionId: r.institutionId, product: r.product,
    productType: r.productType as DepositKind, termMonths: r.termMonths, rate: Number(r.rate), tiers: r.tiers,
    minDeposit: r.minDeposit ? Number(r.minDeposit) : null, maxDeposit: r.maxDeposit ? Number(r.maxDeposit) : null,
  }, own, advice.interestTax, advice.savingsCapHit)];
  }));
  // products picked (row checkboxes) for the "what if I open these" simulation
  // "recommend a set": the best combination for the user's withdrawable money (no-condition products
  // first; with ?mixcond=1 conditional ones too), shown in the simulator
  const mixFor = (includeConditional: boolean) => recommendMix({
    accounts: accounts.map((x) => ({ id: x.id, balance: x.balance, rate: x.rate, type: x.type, taxFree: x.taxFree })),
    products: allRows.filter((r) => !closed(r) && !heldBy(r)).map((r) => ({
      id: r.id, productType: r.productType as DepositKind, termMonths: r.termMonths, rate: Number(r.rate), tiers: r.tiers,
      minDeposit: r.minDeposit ? Number(r.minDeposit) : null, maxDeposit: r.maxDeposit ? Number(r.maxDeposit) : null,
      conditional: Boolean(r.requires),
    })),
    interestTax: advice.interestTax, emergency: advice.emergencyTarget, maxLockMonths: MAX_LOCK_MONTHS, includeConditional,
  });
  const mix = mixFor(sp.mixcond === "1");
  const mixPool = mix.pool;
  /** link that loads a recommended set into the simulator (`apply` false: only flip the option) */
  const mixHref = (includeConditional: boolean, apply = true) => {
    if (!apply) return qs({ mixcond: includeConditional ? "1" : undefined, detail: undefined });
    const m = includeConditional === (sp.mixcond === "1") ? mix : mixFor(includeConditional);
    return `${qs({
      pick: m.picks.map((x) => x.id).join(",") || undefined,
      amt: m.picks.map((x) => `${x.id}:${Math.round(x.amount)}`).join(",") || undefined,
      src: m.picks.length ? "pool" : undefined, mix: m.picks.length ? "1" : undefined,
      mixcond: includeConditional ? "1" : undefined, detail: undefined, n: undefined,
    })}#simulate`;
  };
  const pickIds = (sp.pick ?? "").split(",").map(Number).filter((n) => n > 0);
  // amounts from the recommended set: ?amt=12:10000,34:250000
  const amtById = new Map((sp.amt ?? "").split(",").map((x) => x.split(":").map(Number) as [number, number]).filter(([i, v]) => i > 0 && v > 0));
  const accountIdByName = new Map(accounts.map((x) => [x.name, x.id]));
  const simProducts: SimProduct[] = pickIds.flatMap((id) => {
    const r = allRows.find((x) => x.id === id) ?? listed.find((x) => x.id === id);
    if (!r) return [];
    const s = suggestions.get(r.id);
    const move = s?.kind === "move" ? s : null;
    const min = r.minDeposit ? Number(r.minDeposit) : null;
    return [{
      id: r.id, institution: r.institution.nameTh, product: r.product, productType: r.productType, termMonths: r.termMonths,
      rate: Number(r.rate), tiers: r.tiers, minDeposit: min, maxDeposit: r.maxDeposit ? Number(r.maxDeposit) : null,
      defaultAmount: amtById.get(r.id) ?? move?.amount ?? Math.max(min ?? 0, 10_000),
      defaultFrom: sp.src !== "pool" && move ? String(accountIdByName.get(move.account) ?? "") || null : null,
    }];
  });
  const gainOf = (r: RateRow) => { const s = suggestions.get(r.id); return s?.kind === "move" ? s.gain : null; };

  // "for you" (default): only products worth moving money to; products you already hold,
  // closed to new accounts, or with no gain for you are left out, and those with no
  // required extra product come first. "all" lists everything.
  const forYou = sp.view !== "all";
  const noCond = sp.nocond === "1"; // hide products that need another product alongside
  const pool = listed.filter((r) => (!forYou || suggestions.get(r.id)?.kind === "move") && (!noCond || !r.requires));
  const [sort, dir] = parseSort(sp.sort, sp.dir, SORT_KEYS, forYou ? ["gain", "desc"] : ["net", "desc"]);
  const sorted = sortRows(pool, (r) => {
    switch (sort) {
      case "bank": return r.institution.nameTh;
      case "product": return r.product;
      case "term": return r.termMonths ?? 0;
      case "rate": return Number(r.rate);
      case "min": return r.minDeposit === null ? 0 : Number(r.minDeposit);
      case "date": return r.effectiveDate;
      case "gain": return gainOf(r);
      default: return userNet(r);
    }
  }, dir);
  // for you, default order: products that need no other product first, then those that do (each by gain)
  const rows = forYou && !sp.sort ? [...sorted.filter((r) => !r.requires), ...sorted.filter((r) => r.requires)] : sorted;
  const canEdit = (r: RateRow) => r.userId === me.id || me.isAdmin;
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { view: sp.view, nocond: sp.nocond, pick: sp.pick, amt: sp.amt, src: sp.src, mix: sp.mix, mixcond: sp.mixcond, type: sp.type, term: sp.term, bank: sp.bank, sort: sp.sort, dir: sp.dir, n: sp.n, detail: sp.detail, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${PATHS.DEPOSIT_RATES}?${s}` : PATHS.DEPOSIT_RATES;
  };
  const sortHref = (s: string, d: SortDir) => qs({ sort: s, dir: d, detail: undefined, n: undefined });
  // infinite scroll: show PAGE more rows each time the end of the table comes into view
  const shown = Math.min(rows.length, Math.max(PAGE, Number(sp.n) || PAGE));
  const visible = rows.slice(0, shown);
  const nextHref = shown < rows.length ? qs({ n: String(shown + PAGE), detail: undefined }) : null;
  const a = t.advice;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <RatesTabs active="deposit" labels={t.tabs} />

      <Section title={a.title} className="mb-4">
        {now.cash <= 0 ? <p className="text-sm text-ink-2">{a.noCash}</p> : (
          <div className="space-y-4">
            <div className="grid-fluid-4">
              <div className="tile"><div className="hint">{a.cash}</div><div className="text-lg font-semibold"><DisplayMoney value={now.cash} digits={2} /></div></div>
              <div className="tile"><div className="hint">{a.now}</div><div className="text-lg font-semibold"><DisplayMoney value={now.netYearly} digits={0} /><span className="text-sm font-normal text-ink-2">{a.perYear}</span></div></div>
              <div className="tile"><div className="hint">{a.monthlyNow(monthDays)}</div><div className="text-lg font-semibold"><DisplayMoney value={thisMonth} digits={0} /><span className="text-sm font-normal text-ink-2">{a.perMonth}</span></div></div>
              <div className="tile"><div className="hint">{a.avgRate}</div><div className="text-lg font-semibold"><Pct value={now.cash > 0 ? now.netYearly / now.cash : 0} digits={2} /> <span className="text-xs font-normal text-ink-2">{a.net}</span></div></div>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {nowRows.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className="truncate">{x.name}</span>
                      {x.rate === 0 ? <span className="chip text-warn">{a.noInterest}</span>
                        : x.taxed ? <span className="chip">{a.taxed(pct(advice.interestTax))}</span>
                        : <span className="chip text-pos">{a.untaxed}</span>}
                    </div>
                    <div className="hint truncate">
                      {[x.institution?.nameTh, labels.accountType[x.type] ?? x.type, x.rateProduct].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="flex items-baseline gap-4 text-right text-sm">
                    <div><div className="hint">{a.balance}</div><DisplayMoney value={x.balance} digits={2} /></div>
                    <div><div className="hint">{a.rate}</div><Pct value={x.rate} digits={2} /></div>
                    <div className="min-w-24"><div className="hint">{a.interest}</div><span className="font-semibold"><DisplayMoney value={x.net} digits={0} /></span><span className="text-xs text-ink-2">{a.perYear}</span></div>
                  </div>
                </li>
              ))}
            </ul>
            {now.savingsInterest > 0 ? (
              <div>
                <div className="mb-1.5 flex justify-between gap-3 text-xs">
                  <span className="text-ink-2">{a.savingsCap}</span>
                  <span className="num"><DisplayMoney value={now.savingsInterest} digits={0} /> / <DisplayMoney value={SAVINGS_TAX_FREE_INTEREST_CAP} digits={0} /></span>
                </div>
                <GradientBar value={now.savingsInterest / SAVINGS_TAX_FREE_INTEREST_CAP} label={a.savingsCap} />
                {now.savingsCapHit ? <p className="mt-1.5 text-xs text-neg">{a.capHitNow}</p> : null}
              </div>
            ) : null}
          </div>
        )}
        {taxFreeFixed.length ? <p className="mt-3 hint">{a.excludesTaxFree(taxFreeFixed.length)} <DisplayMoney value={taxFreeFixedTotal} digits={0} /></p> : null}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-sm">
          <span className="text-ink-2">
            {tax.saved ? a.taxChosen(pct(tax.result.marginalRate)) : a.taxLine(pct(tax.result.marginalRate))}
            {" · "}{a.interestTax(pct(advice.interestTax))}
            <span className="block hint">{a.interestTaxWhy}</span>
          </span>
          <Link href={PATHS.TAX} className="btn-ghost ml-auto">{a.taxEdit}</Link>
        </div>
      </Section>

      <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {advice.bestByTerm.map(({ termMonths, pick }) => {
          const label = <div className="hint">{termMonths === null ? t.bestSavings : t.bestTerm(termMonths)}</div>;
          // the best product of each term opens its details in the side panel
          return pick ? (
            <Link key={String(termMonths)} scroll={false} href={qs({ detail: String(pick.option.id) })} title={`${pick.option.product} · ${t.table.details}`}
              className="card group block p-4 transition hover:border-secondary/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none">
              {label}
              <div className="mt-1 text-lg font-semibold" title={t.bestNote}><Pct value={pick.netRate} digits={3} /></div>
              <div className="truncate text-xs text-ink-2">{pick.option.institution} · <Pct value={pick.option.rate} digits={3} /></div>
              <div className="link mt-1 truncate text-xs font-normal group-hover:text-primary">{pick.option.product}</div>
            </Link>
          ) : (
            <div key={String(termMonths)} className="card p-4">{label}<div className="mt-1 text-ink-3">–</div></div>
          );
        })}
      </div>

      {me.isAdmin ? <RateImport /> : null}

      <MixBar t={t.mix} cash={mixPool} picks={mix.picks.length} href={mixHref(sp.mixcond === "1")}
        toggleHref={mixHref(sp.mixcond !== "1", sp.mix !== "1")} includeCond={sp.mixcond === "1"} />
      <Simulator mix={sp.mix === "1"} products={simProducts} interestTax={advice.interestTax}
        accounts={accounts.map((x) => ({ id: x.id, name: x.name, balance: x.balance, rate: x.rate, type: x.type, taxFree: x.taxFree }))} />

      <Section title={t.table.title(rows.length)} actions={
        <div className="flex flex-wrap gap-1 text-xs">
          <Link scroll={false} className={`chip ${!types.length ? "bg-brand border-transparent" : ""}`} aria-pressed={!types.length} href={qs({ type: undefined, detail: undefined, n: undefined })}>{t.table.allTypes}</Link>
          {Object.entries(TYPE).map(([k, v]) => {
            // each chip toggles its type in / out of the set
            const on = types.includes(k);
            const next = on ? types.filter((x) => x !== k) : [...types, k];
            return <Link key={k} scroll={false} aria-pressed={on} className={`chip ${on ? "bg-brand border-transparent" : ""}`} href={qs({ type: next.length ? next.join(",") : undefined, detail: undefined, n: undefined })}>{on ? "✓ " : ""}{v}</Link>;
          })}
        </div>
      }>
        <nav className="seg mb-3" aria-label={t.table.view}>
          <Link scroll={false} className="seg-item" aria-current={forYou ? "page" : undefined} href={qs({ view: undefined, sort: undefined, dir: undefined, detail: undefined, n: undefined })}>{t.table.forYou}</Link>
          <Link scroll={false} className="seg-item" aria-current={!forYou ? "page" : undefined} href={qs({ view: "all", sort: undefined, dir: undefined, detail: undefined, n: undefined })}>{t.table.all}</Link>
        </nav>
        <FilterForm className="mb-3 flex flex-wrap gap-2 text-sm" action={PATHS.DEPOSIT_RATES}>
          {sp.pick ? <input type="hidden" name="pick" value={sp.pick} /> : null}
          {sp.view ? <input type="hidden" name="view" value={sp.view} /> : null}
          {sp.type ? <input type="hidden" name="type" value={sp.type} /> : null}
          {sp.sort ? <input type="hidden" name="sort" value={sp.sort} /> : null}
          {sp.dir ? <input type="hidden" name="dir" value={sp.dir} /> : null}
          <Select className="input w-auto" name="bank" defaultValue={sp.bank ?? ""}><option value="">{t.table.allBanks}</option>{inst.map((i) => <option key={i.id} value={i.id}>{i.nameTh}</option>)}</Select>
          <Select className="input w-auto" name="term" defaultValue={sp.term ?? ""}><option value="">{t.table.allTerms}</option>{[3, 6, 7, 10, 12, 18, 24, 36].map((n) => <option key={n} value={n}>{t.table.months(n)}</option>)}</Select>
          <label className="inline-flex items-center gap-2 px-1 text-ink-2">
            <Input type="checkbox" name="nocond" value="1" defaultChecked={noCond} />
            {t.table.noCondition}
          </label>
          <button className="btn-ghost">{t.table.filter}</button>
        </FilterForm>
        {rows.length === 0 ? (
          forYou ? <Empty>{t.table.forYouEmpty} <Link scroll={false} className="link" href={qs({ view: "all", sort: undefined, dir: undefined, n: undefined })}>{t.table.seeAll}</Link></Empty> : <Empty>{t.table.empty}</Empty>
        ) : (
          <div className="table-scroll">
            <table className="rtable w-full md:min-w-table-xl">
              <thead><tr>
                <SortHeader label={t.table.bank} field="bank" sort={sort} dir={dir} href={sortHref} />
                <SortHeader label={t.table.product} field="product" sort={sort} dir={dir} href={sortHref} />
                <SortHeader label={t.table.rate} field="rate" sort={sort} dir={dir} href={sortHref} numeric />
                <SortHeader label={t.table.afterTax} field="net" sort={sort} dir={dir} href={sortHref} numeric />
                <SortHeader label={t.table.term} field="term" sort={sort} dir={dir} href={sortHref} numeric />
                <SortHeader label={t.table.minDeposit} field="min" sort={sort} dir={dir} href={sortHref} numeric />
                <th className="th">{t.table.requires}</th>
                <SortHeader label={t.table.suggestion} field="gain" sort={sort} dir={dir} href={sortHref} numeric />
                {me.isAdmin ? <SortHeader label={t.table.updated} field="date" sort={sort} dir={dir} href={sortHref} numeric /> : null}
                <th className="th" />
              </tr></thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} id={`rate-${r.id}`} className="border-t border-line align-top">
                    <td className="td whitespace-nowrap">
                      <span className="inline-flex items-center gap-2.5">
                        <PickBox id={r.id} label={t.sim.pick} />
                        <BankDot color={r.institution.color} name={r.institution.nameTh} />
                      </span>
                    </td>
                    <td data-label={t.table.product} className="td min-w-56 max-w-xs">
                      {r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="link-quiet">{r.product}</a> : <div>{r.product}</div>}
                      <div className="hint">{TYPE[r.productType]}</div>
                      {r.openUntil ? (
                        closed(r)
                          ? <div className="mt-1 text-xs font-medium text-neg">{t.table.openClosed(formatDate(locale, r.openUntil))}</div>
                          : <div className="mt-1 text-xs text-warn">{t.table.openUntil(formatDate(locale, r.openUntil))}</div>
                      ) : null}
                      {conditionsOf(r) ? <div className="mt-1 line-clamp-2 text-xs text-ink-3" title={conditionsOf(r)!}>{conditionsOf(r)}</div> : null}
                      <Link scroll={false} className="link mt-1 inline-block text-xs" href={qs({ detail: String(r.id) })}>
                        {t.table.details}
                      </Link>
                    </td>
                    <td data-label={t.table.rate} className="td-num text-ink-2">
                      <RateCell r={r} hint={t.table.tiered} />
                    </td>
                    <td data-label={t.table.afterTax} className="td-num font-medium text-pos"><Pct value={userNet(r)} digits={3} /></td>
                    <td data-label={t.table.term} className="td whitespace-nowrap text-ink-2">{r.termMonths ? t.table.months(r.termMonths) : t.table.noLimit}</td>
                    <td data-label={t.table.minDeposit} className="td-num text-ink-2">{r.minDeposit === null || Number(r.minDeposit) === 0 ? t.table.noLimit : <DisplayMoney value={Number(r.minDeposit)} digits={0} />}</td>
                    <td data-label={t.table.requires} className="td max-w-48 text-xs text-ink-2">{r.requires ?? t.table.none}</td>
                    <td data-label={t.table.suggestion} className="td text-xs">
                      {(() => {
                        const s = suggestions.get(r.id);
                        if (closed(r)) return <span className="text-ink-3">{t.table.noSuggestClosed}</span>;
                        if (!s) return <span className="text-ink-3">–</span>;
                        if (s.kind === "yours") return <span className="chip">{t.table.yours}</span>;
                        return (
                          <div>
                            <div className="font-medium"><DisplayMoney value={s.gain} digits={0} signed />{t.advice.perYear}</div>
                            <div className="text-ink-2">{t.table.moveFrom(s.account)} · <DisplayMoney value={s.amount} digits={0} /></div>
                            <div className="text-ink-3"><Pct value={s.accountNetRate} digits={3} /> → <Pct value={s.netRate} digits={3} /></div>
                          </div>
                        );
                      })()}
                    </td>
                    {me.isAdmin ? <td data-label={t.table.updated} className="td whitespace-nowrap text-xs text-ink-3">{formatDate(locale, r.effectiveDate)}</td> : null}
                    <td className="td-num">
                      {canEdit(r) ? (
                        <>
                          <DeleteButton action={deleteRate} id={r.id} />
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE ? <LoadMore next={nextHref} status={c.shownOf(shown, rows.length)} labels={{ more: c.loadMore, loading: c.loadingMore }} /> : null}
        <p className="mt-3 hint">{t.table.note}</p>
      </Section>
      {detailId ? (() => {
        const r = rows.find((x) => x.id === detailId) ?? all?.find((x) => x.id === detailId);
        return (
          <Drawer closeHref={qs({ detail: undefined })} closeLabel={t.table.close}
            title={detail?.product ?? r?.product ?? t.table.details}
            subtitle={r ? <BankDot color={r.institution.color} name={r.institution.nameTh} /> : null}>
            {r ? (
              <dl className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([
                  [t.table.rate, <RateCell key="r" r={r} hint={t.table.tiered} />],
                  [t.table.afterTax, <span key="n" className="text-pos"><Pct value={userNet(r)} digits={3} /></span>],
                  [t.table.term, r.termMonths ? t.table.months(r.termMonths) : t.table.noLimit],
                  [t.table.minDeposit, r.minDeposit === null || Number(r.minDeposit) === 0 ? t.table.noLimit : <DisplayMoney key="m" value={Number(r.minDeposit)} digits={0} />],
                ] as [string, React.ReactNode][]).map(([k, v]) => (
                  <div key={k} className="tile"><dt className="hint">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>
                ))}
              </dl>
            ) : null}
            {r?.openUntil ? (
              <p className={`mb-4 rounded-xl px-3 py-2 text-sm ${closed(r) ? "bg-neg/10 text-neg" : "bg-warn/10 text-warn"}`}>
                {closed(r) ? t.table.openClosed(formatDate(locale, r.openUntil)) : t.table.openUntil(formatDate(locale, r.openUntil))}
              </p>
            ) : null}
            {r?.requires || (r && conditionsOf(r)) ? (
              <div className="mb-5 space-y-1 text-sm">
                {r.requires ? <p><span className="text-ink-3">{t.table.requires}: </span>{r.requires}</p> : null}
                {conditionsOf(r) ? <p className="whitespace-pre-line text-ink-2">{conditionsOf(r)}</p> : null}
              </div>
            ) : null}
            {r?.tiers ? (
              <TierTable tiers={r.tiers} yours={amountFor(r)} labels={{ title: t.table.tiersTitle, whole: t.table.tierWhole, progressive: t.table.tierProgressive, balance: t.table.tierBalance, rate: t.table.tierRate, yours: t.table.tierYours }} />
            ) : null}
            {detail ? <RateDetailPanel details={detail} labels={t.table} /> : <p className="hint">{t.table.noDetails}</p>}
            {(detail?.sourceUrl ?? r?.sourceUrl) ? (
              <a className="btn-ghost mt-4" href={(detail?.sourceUrl ?? r?.sourceUrl)!} target="_blank" rel="noopener noreferrer">{t.table.sourcePage}</a>
            ) : null}
          </Drawer>
        );
      })() : null}
    </>
  );
}

/** Condition notes without repeats, or tier text the tier table already shows. */
const conditionsOf = (r: RateRow) => tidyConditions(r.conditions, Boolean(r.tiers?.tiers.length));

/** Headline rate; for a tiered product the range ("0.50% – 1.35%") and "depends on balance". */
function RateCell({ r, hint }: { r: RateRow; hint: string }) {
  const range = tierRange(r.tiers);
  if (!range || range[0] === range[1]) return <Pct value={Number(r.rate)} digits={3} />;
  return (
    <span className="inline-flex flex-col items-end">
      <span className="whitespace-nowrap"><Pct value={range[0]} digits={2} /> – <Pct value={range[1]} digits={2} /></span>
      <span className="text-xs text-ink-3">{hint}</span>
    </span>
  );
}

const bahtFmt = (n: number) => n.toLocaleString("th-TH");
/** "≤ 1,000,000" · "1,000,001 – 5,000,000" · "> 5,000,000" */
function tierBounds(t: RateTier) {
  if (t.max === null) return `${t.minInclusive ? "≥" : ">"} ${bahtFmt(t.min)}`;
  if (t.min === 0) return `${t.maxInclusive ? "≤" : "<"} ${bahtFmt(t.max)}`;
  return `${bahtFmt(t.min)} – ${bahtFmt(t.max)}`;
}

/** The balance tiers of a product, with the user's amount marked. */
function TierTable({ tiers, yours, labels }: {
  tiers: NonNullable<RateRow["tiers"]>;
  yours: number;
  labels: { title: string; whole: string; progressive: string; balance: string; rate: string; yours: string };
}) {
  const inTier = (t: RateTier, x: number) =>
    x > 0 && (t.minInclusive ? x >= t.min : x > t.min) && (t.max === null || (t.maxInclusive ? x <= t.max : x < t.max));
  return (
    <section className="mb-5">
      <h3 className="mb-1 text-base font-semibold">{labels.title}</h3>
      <p className="mb-2 hint">{tiers.mode === "whole" ? labels.whole : labels.progressive}</p>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-ink-3"><th className="th">{labels.balance}</th><th className="th text-right">{labels.rate}</th></tr></thead>
        <tbody>
          {tiers.tiers.map((t, i) => {
            const mine = inTier(t, yours);
            return (
              <tr key={i} className={`border-t border-line ${mine ? "bg-surface-2 font-medium" : ""}`}>
                <td className="td num">{tierBounds(t)}{mine ? <span className="ml-2 chip text-xs">{labels.yours}</span> : null}</td>
                <td className="td-num"><Pct value={t.rate} digits={2} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** The "recommend a set" button above the simulator, with the conditional-products option. */
function MixBar({ t, cash, picks, href, toggleHref, includeCond }: {
  t: { button: string; hint: (cash: string) => string; includeCond: string; none: string; noCash: string };
  cash: number; picks: number; href: string; toggleHref: string; includeCond: boolean;
}) {
  return (
    <div className="card card-pad mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      {cash <= 0 ? <p className="text-sm text-ink-2">{t.noCash}</p> : (
        <>
          {picks ? <Link href={href} className="btn">{t.button}</Link> : <span className="text-sm text-ink-2">{t.none}</span>}
          <Link scroll={false} href={toggleHref} aria-pressed={includeCond} className="inline-flex items-center gap-2 text-sm text-ink-2 hover:text-ink">
            <span aria-hidden className={`grid size-4 place-items-center rounded border ${includeCond ? "border-transparent bg-primary text-xs text-white" : "border-line"}`}>{includeCond ? "✓" : ""}</span>
            {t.includeCond}
          </Link>
          <p className="hint basis-full">{t.hint(Math.round(cash).toLocaleString("th-TH"))}</p>
        </>
      )}
    </div>
  );
}
