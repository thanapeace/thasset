import Link from "next/link";
import { num } from "@thasset/core";
import { CashflowChart } from "@/components/CashflowChart";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Donut, Legend, Meter, Ring, ShareBar, chartColor } from "@/components/charts";
import { Icon } from "@/components/Icon";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Empty, PageHeader } from "@/components/ui";
import type { AccountRow, CardRow, CashflowMonth, Category, CategoryTotal, HoldingRow, LoanRow, RetirementProjection, Transaction } from "@thasset/shared";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { todayISO } from "@/utils/date";
import { formatDate, formatMonth, intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { dashboardMessages } from "../messages";

const RANGES = [6, 12] as const;

/** A dashboard panel: rounded card with a title row (no divider) and an optional action. */
function Panel({ title, action, className = "", children }: { title: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`@container card card-pad flex min-w-0 flex-col ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function More({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="icon-btn" aria-label={label} title={label}><Icon name="chevronRight" className="size-4" /></Link>;
}

export async function DashboardContainer({ sp }: { sp: { range?: string } }) {
  const locale = await getLocale();
  const t = await getMessages(dashboardMessages);
  const range = RANGES.find((r) => String(r) === sp.range) ?? 6;
  const today = todayISO();
  const month = today.slice(0, 7);
  const [accs, cards, hs, ls, flow, ret, txns, byCat, cats] = await Promise.all([
    api.get<AccountRow[]>(API.ACCOUNTS.LIST()),
    api.get<CardRow[]>(API.CARDS.LIST()),
    api.get<HoldingRow[]>(API.HOLDINGS.LIST()),
    api.get<LoanRow[]>(API.LOANS.LIST()),
    api.get<CashflowMonth[]>(API.TRANSACTIONS.CASHFLOW(range)),
    api.get<RetirementProjection>(API.RETIREMENT.PROJECTION),
    api.get<Transaction[]>(API.TRANSACTIONS.LIST(month)),
    api.get<CategoryTotal[]>(API.TRANSACTIONS.EXPENSE_BY_CATEGORY(month)),
    api.get<Category[]>(API.CATEGORIES.LIST(true)),
  ]);

  const cash = accs.reduce((s, a) => s + a.balance, 0);
  const invest = hs.reduce((s, h) => s + (h.value ?? 0), 0);
  const cardDebt = cards.reduce((s, c) => s + c.outstanding + c.cashOutstanding, 0);
  const activeLoans = ls.filter((l) => !l.status.done);
  const loanDebt = activeLoans.reduce((s, l) => s + l.status.balance, 0);
  const debt = cardDebt + loanDebt;
  const netWorth = cash + invest - debt;
  const thisMonth = flow[flow.length - 1] ?? { month, income: 0, expense: 0 };
  const rangeNet = flow.reduce((s, f) => s + f.income - f.expense, 0);
  const r = ret.result;
  const empty = accs.length === 0 && cards.length === 0 && hs.length === 0;

  // cards: those with a closed statement still to pay come first (soonest due date first); then the rest
  // (bill already paid, or still before the cut-off) by their next cut-off. The soonest leads, all are listed.
  const toPay = (c: CardRow) => (c.nextDueAmount ?? 0) > 0;
  const sortDate = (c: CardRow) => (toPay(c) ? c.nextDue.dueDate : c.cycle.statementDate);
  const byDue = [...cards].sort((a, b) => Number(toPay(b)) - Number(toPay(a)) || sortDate(a).localeCompare(sortDate(b)));
  const lead = byDue[0];
  /** what a card's line says: the bill to pay and its due date, else what it owes and its next cut-off */
  const cardLine = (c: CardRow, short = false) => {
    const fmt = (d: string) => formatDate(locale, d, short ? { day: "numeric", month: "short" } : undefined);
    if (toPay(c)) return { label: t.toPay, amount: c.nextDueAmount!, sub: t.dueOn(fmt(c.nextDue.dueDate)) };
    const cut = t.nextCut(fmt(c.cycle.statementDate));
    return { label: t.outstanding, amount: c.outstanding + c.cashOutstanding, sub: c.nextDueAmount === 0 ? `${t.billPaid} · ${cut}` : cut };
  };
  const leadLine = lead ? cardLine(lead) : null;
  const limit = cards.reduce((s, c) => s + Number(c.creditLimit), 0);
  const used = cards.reduce((s, c) => s + c.outstanding + c.installmentBalance, 0);

  const where = [
    { label: t.deposits, value: Math.max(0, cash), color: chartColor(0) },
    { label: t.investments, value: Math.max(0, invest), color: chartColor(1) },
  ];
  const expenseTotal = byCat.reduce((s, c) => s + c.total, 0);
  // the five biggest categories, the rest folded into "other"
  const top = byCat.slice(0, 5).map((c, i) => ({ label: c.category?.name ?? t.uncategorized, value: c.total, color: chartColor(i) }));
  const rest = byCat.slice(5).reduce((s, c) => s + c.total, 0);
  const slices = rest > 0 ? [...top, { label: t.otherCats, value: rest, color: chartColor(5) }] : top;

  const catBy = new Map(cats.map((c) => [c.id, c]));
  const recent = [...txns].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 5);
  const goals = [
    { key: "ret", name: t.retirement, sub: r.reachTargetAge !== null ? t.reachAt(r.reachTargetAge) : t.saveMoreText, value: r.progress, href: PATHS.RETIREMENT, color: chartColor(0) },
    ...activeLoans.sort((a, b) => a.status.remaining - b.status.remaining).slice(0, 3).map((l, i) => ({
      key: `l${l.id}`, name: l.name, sub: t.left(l.status.remaining), value: l.termMonths ? l.status.paid / l.termMonths : 0, href: PATHS.LOANS, color: chartColor(i + 1),
    })),
  ];

  return (
    <>
      <PageHeader title={t.title} subtitle={new Date(`${today}T00:00:00`).toLocaleDateString(intlTag(locale), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<Link href={PATHS.TRANSACTIONS} className="btn-primary"><Icon name="plus" className="size-4" />{t.addTxn}</Link>} />
      {empty ? (
        <div className="card card-pad mb-4 text-sm">
          <div className="font-medium">{t.start.title}</div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-2">
            <li><Link className="underline" href={PATHS.ACCOUNTS}>{t.start.addAccount}</Link>{t.start.withOpening}</li>
            <li><Link className="underline" href={PATHS.CREDIT_CARDS}>{t.start.addCard}</Link>{t.start.listSep}<Link className="underline" href={PATHS.LOANS}>{t.start.addLoan}</Link>{t.start.listSep}<Link className="underline" href={PATHS.INSURANCE}>{t.start.addInsurance}</Link></li>
            <li><Link className="underline" href={PATHS.INVESTMENTS}>{t.start.addInvestment}</Link>{t.start.autoPrices}</li>
            <li>{t.start.fill}<Link className="underline" href={PATHS.TAX}>{t.start.tax}</Link>{t.start.thenSet}<Link className="underline" href={PATHS.RETIREMENT}>{t.start.retirement}</Link></li>
            <li>{t.start.log}<Link className="underline" href={PATHS.TRANSACTIONS}>{t.start.transactions}</Link>{t.start.regularly}</li>
          </ol>
        </div>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-12">
        {/* net worth */}
        <Panel title={t.netWorth} className="xl:col-span-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <div className="text-3xl font-semibold tracking-tight"><DisplayMoney value={netWorth} /></div>
            <span className={`chip ${thisMonth.income - thisMonth.expense >= 0 ? "text-pos" : "text-neg"}`}>
              <DisplayMoney value={thisMonth.income - thisMonth.expense} signed digits={0} />&nbsp;{t.thisMonth}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href={PATHS.TRANSACTIONS} className="btn-primary rounded-full">{t.addTxn}</Link>
            <Link href={PATHS.ACCOUNTS} className="btn-ghost rounded-full">{t.accounts}</Link>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
            <div><dt className="hint">{t.deposits}</dt><dd className="font-medium"><DisplayMoney value={cash} digits={0} /></dd></div>
            <div><dt className="hint">{t.investments}</dt><dd className="font-medium"><DisplayMoney value={invest} digits={0} /></dd></div>
            <div><dt className="hint">{t.debt}</dt><dd className="font-medium text-neg"><DisplayMoney value={debt} digits={0} /></dd></div>
          </dl>
          <div className="mt-auto pt-5">
            <ShareBar slices={where} label={t.whereMoney} />
            <div className="mt-2 flex justify-between text-xs text-ink-3">
              {where.map((w) => <span key={w.label} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: w.color }} />{w.label}</span>)}
            </div>
          </div>
        </Panel>

        {/* cash flow */}
        <Panel title={t.flow} className="md:col-span-2 xl:col-span-5"
          action={<nav className="seg" aria-label={t.range}>{RANGES.map((n) => (
            <Link key={n} href={n === 6 ? PATHS.HOME : `${PATHS.HOME}?range=${n}`} className="seg-item" aria-current={n === range ? "page" : undefined}>{t.months(n)}</Link>
          ))}</nav>}>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <div className="text-2xl font-semibold tracking-tight"><DisplayMoney value={rangeNet} signed digits={0} /></div>
            <span className="hint">{t.netOver(range)}</span>
          </div>
          <CashflowChart rows={flow.map((f) => ({ ...f, label: formatMonth(locale, f.month) }))} />
        </Panel>

        {/* cards */}
        <Panel title={t.cards} className="xl:col-span-3" action={<More href={PATHS.CREDIT_CARDS} label={t.all} />}>
          {lead ? (
            <>
              <div className="card-face">
                <svg aria-hidden viewBox="0 0 200 80" className="pointer-events-none absolute -right-4 -bottom-2 h-24 w-56 opacity-25" fill="none" stroke="currentColor" strokeWidth={6} strokeLinecap="round">
                  <path d="M4 60 C30 10, 50 10, 70 50 S110 90, 130 40 S170 0, 196 30" />
                </svg>
                <div className="flex items-start justify-between gap-2 text-sm">
                  <span className="font-medium">{lead.name}</span>
                  <Icon name="card" className="size-5 opacity-80" />
                </div>
                <div className="mt-6 text-xs opacity-80">{leadLine!.label}</div>
                <div className="text-xl font-semibold"><DisplayMoney value={leadLine!.amount} /></div>
                <div className="mt-1 text-xs opacity-80">{leadLine!.sub}</div>
              </div>
              {byDue.length > 1 ? (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {byDue.slice(1).map((c) => {
                    const line = cardLine(c, true);
                    return (
                      <li key={c.id} className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-ink-2">{c.name}</span>
                          <span className="hint block">{line.sub}</span>
                        </span>
                        <DisplayMoney value={line.amount} digits={0} />
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <div className="mt-auto pt-4">
                <div className="mb-2 flex justify-between text-xs"><span className="text-ink-2">{t.limitUsed}</span><span className="num font-medium">{limit > 0 ? Math.round((used / limit) * 100) : 0}%</span></div>
                <Meter value={limit > 0 ? used / limit : 0} label={t.limitUsed} />
                <div className="mt-2 hint"><DisplayMoney value={used} digits={0} /> / <DisplayMoney value={limit} digits={0} /></div>
              </div>
            </>
          ) : <Empty><Link className="underline" href={PATHS.CREDIT_CARDS}>{t.start.addCard}</Link></Empty>}
        </Panel>

        {/* goals: retirement and installments */}
        <Panel title={t.goals} className="xl:col-span-4">
          <ul className="space-y-2">
            {goals.map((g) => (
              <li key={g.key}>
                <Link href={g.href} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface-2">
                  <Ring value={g.value} color={g.color} label={g.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block truncate hint">{g.sub}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {r.reachTargetAge === null && r.extraMonthlyNeeded > 0 ? (
            <p className="mt-auto pt-3 hint">{t.saveMore} <DisplayMoney value={r.extraMonthlyNeeded} digits={0} />{t.perMonth}</p>
          ) : null}
        </Panel>

        {/* expenses by category */}
        <Panel title={t.expenses(formatMonth(locale, month))} className="xl:col-span-5" action={<More href={PATHS.TRANSACTIONS} label={t.all} />}>
          {slices.length === 0 ? <Empty>{t.noExpense}</Empty> : (
            <div className="grid items-center gap-5 @md:grid-cols-2">
              <Donut slices={slices} size={190} label={t.expenses(formatMonth(locale, month))}>
                <div>
                  <div className="hint">{t.total}</div>
                  <div className="text-lg font-semibold"><DisplayMoney value={expenseTotal} digits={0} /></div>
                </div>
              </Donut>
              <Legend slices={slices} />
            </div>
          )}
        </Panel>

        {/* recent transactions */}
        <Panel title={t.recent} className="md:col-span-2 xl:col-span-3" action={<More href={PATHS.TRANSACTIONS} label={t.all} />}>
          {recent.length === 0 ? <Empty>{t.noTxn}</Empty> : (
            <ul className="space-y-2">
              {recent.map((x) => {
                const cat = x.categoryId ? catBy.get(x.categoryId) : null;
                const sign = x.kind === "income" ? 1 : x.kind === "expense" ? -1 : 0;
                return (
                  <li key={x.id} className="tile flex items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-secondary" aria-hidden>
                      {x.kind === "transfer" ? <Icon name="transactions" className="size-4" /> : x.kind === "card_payment" ? <Icon name="card" className="size-4" /> : <CategoryIcon icon={cat?.icon} className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{x.note || cat?.name || t.kinds[x.kind]}</span>
                      <span className="block hint">{formatDate(locale, x.date, { day: "numeric", month: "short" })}</span>
                    </span>
                    <span className="text-right">
                      <DisplayMoney value={sign === 0 ? num(x.amount) : sign * num(x.amount)} signed={sign !== 0} digits={0} className="block text-sm font-medium"
                        currency={x.accountId ? accs.find((a) => a.id === x.accountId)?.currency : undefined} />
                      <span className="block hint">{t.kinds[x.kind]}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
