import Link from "next/link";
import { num } from "@thasset/core";
import type { AccountRow, CardRow, Category, Transaction } from "@thasset/shared";
import { deleteAccount, toggleArchiveAccount } from "@/app/api/accounts/actions/account.action";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Donut, chartColor } from "@/components/charts";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Drawer } from "@/components/Drawer";
import { Icon } from "@/components/Icon";
import { Pct } from "@/components/Money";
import { BankDot, Empty } from "@/components/ui";
import { API } from "@/constants/api";
import { LABELS } from "@/constants/labels";
import { PATHS } from "@/constants/path";
import { common, formatDate, formatMonth } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { accountsMessages } from "../messages";

const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Slide-in panel: one account's details and its money in and out for a month. */
export async function AccountDetail({ account: a, accounts, month, href }: {
  account: AccountRow;
  accounts: AccountRow[];
  month: string;
  /** the accounts page URL with `params` merged in */
  href: (params: Record<string, string | undefined>) => string;
}) {
  const [locale, t, c, labels, txns, cards, cats] = await Promise.all([
    getLocale(), getMessages(accountsMessages), getMessages(common), getMessages(LABELS),
    api.get<Transaction[]>(API.TRANSACTIONS.LIST(month, a.id)),
    api.get<CardRow[]>(API.CARDS.LIST(true)),
    api.get<Category[]>(API.CATEGORIES.LIST(true)),
  ]);
  const d = t.detail;
  const accName = new Map(accounts.map((x) => [x.id, x.name]));
  const cardName = new Map(cards.map((x) => [x.id, x.name]));
  const catBy = new Map(cats.map((x) => [x.id, x]));
  const thisMonth = new Date().toLocaleDateString("sv-SE").slice(0, 7);

  // each transaction as seen from this account: + money in, − money out
  const rows = txns.map((x) => {
    const amount = num(x.amount);
    const cat = x.categoryId ? catBy.get(x.categoryId) : undefined;
    if (x.kind === "transfer") {
      const incoming = x.toAccountId === a.id;
      const other = incoming ? (x.cardId ? cardName.get(x.cardId) : accName.get(x.accountId!)) : x.toAccountId ? accName.get(x.toAccountId) : d.investment;
      // a transfer between currencies: what arrived here is toAmount
      return { x, signed: incoming ? (x.toAmount !== null ? num(x.toAmount) : amount) : -amount, label: incoming ? d.transferIn(other ?? "?") : d.transferOut(other ?? "?"), icon: "transfer" as const, cat };
    }
    if (x.kind === "card_payment") return { x, signed: -amount, label: d.cardPayment(cardName.get(x.cardId!) ?? "?"), icon: "card" as const, cat };
    return { x, signed: x.kind === "income" ? amount : -amount, label: cat?.name ?? d.uncategorized, icon: "category" as const, cat };
  });
  const moneyIn = rows.filter((r) => r.signed > 0).reduce((s, r) => s + r.signed, 0);
  const moneyOut = rows.filter((r) => r.signed < 0).reduce((s, r) => s - r.signed, 0);

  /** money one way, by category (transfers / card payments as their own groups): top 5, the rest as "other" */
  const breakdown = (incoming: boolean) => {
    const by = new Map<string, number>();
    for (const r of rows) {
      if (incoming ? r.signed <= 0 : r.signed >= 0) continue;
      const key = r.icon === "transfer" ? (incoming ? d.groupTransferIn : d.groupTransferOut) : r.icon === "card" ? d.groupCard : r.label;
      by.set(key, (by.get(key) ?? 0) + Math.abs(r.signed));
    }
    const sorted = [...by.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    return [...top, ...(rest > 0 ? [[d.other, rest] as [string, number]] : [])].map(([label, value], i) => ({ label, value, color: chartColor(i) }));
  };
  const charts = ([[d.moneyInBy, true, moneyIn], [d.moneyOutBy, false, moneyOut]] as const)
    .map(([title, incoming, total]) => ({ title, total, slices: breakdown(incoming) }))
    .filter((c) => c.total > 0);

  const facts: [string, React.ReactNode][] = [
    [d.bank, <BankDot key="b" color={a.institution?.color} name={a.institution?.nameTh ?? "–"} />],
    [d.type, labels.accountType[a.type]],
    [d.rate, a.rate ? <Pct value={a.rate} digits={3} /> : "–"],
    [d.interest, <DisplayMoney key="i" value={a.yearlyInterest} />],
    ...(a.rateProduct ? [[d.product, a.rateProduct] as [string, React.ReactNode]] : []),
    [d.opening, <span key="o"><DisplayMoney currency={a.currency} value={num(a.openingBalance)} /> <span className="hint">{d.asOf(formatDate(locale, a.openingDate))}</span></span>],
    ...(a.dcaMonthly > 0 ? [[d.dca, <span key="d"><DisplayMoney value={a.dcaMonthly} digits={0} />{d.perMonth}</span>] as [string, React.ReactNode]] : []),
    ...(a.note ? [[d.note, a.note] as [string, React.ReactNode]] : []),
  ];

  return (
    <Drawer
      title={a.name}
      subtitle={<>{a.archived ? <span className="mr-2 text-neg">{d.closed}</span> : null}<DisplayMoney currency={a.currency} value={a.balanceLocal} /></>}
      closeHref={href({ detail: undefined, dm: undefined })}
      closeLabel={d.close}
    >
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-line pb-2">
            <dt className="text-ink-2">{k}</dt><dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link scroll={false} href={href({ edit: String(a.id) })} className="btn-sm">{c.edit}</Link>
        <form action={toggleArchiveAccount}><input type="hidden" name="id" value={a.id} /><button className="btn-sm">{a.archived ? t.list.reopen : t.list.close}</button></form>
        <DeleteButton action={deleteAccount} id={a.id} confirmText={t.list.confirmDelete(a.name)} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{d.month} {formatMonth(locale, month)}</h3>
        <div className="flex gap-1">
          <Link scroll={false} className="btn-sm" href={href({ dm: shift(month, -1) })}>{d.prev}</Link>
          {month < thisMonth ? <Link scroll={false} className="btn-sm" href={href({ dm: shift(month, 1) })}>{d.next}</Link> : null}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-lg bg-surface-2 px-3 py-2"><div className="hint">{d.moneyIn}</div><div className="font-semibold text-income"><DisplayMoney currency={a.currency} value={moneyIn} /></div></div>
        <div className="rounded-lg bg-surface-2 px-3 py-2"><div className="hint">{d.moneyOut}</div><div className="font-semibold text-expense"><DisplayMoney currency={a.currency} value={moneyOut} /></div></div>
        <div className="rounded-lg bg-surface-2 px-3 py-2"><div className="hint">{d.net}</div><div className="font-semibold"><DisplayMoney currency={a.currency} value={moneyIn - moneyOut} signed /></div></div>
      </div>

      {charts.length ? (
        <div className={`mt-4 grid gap-4 ${charts.length > 1 ? "sm:grid-cols-2" : ""}`}>
          {charts.map((ch) => (
            <figure key={ch.title} className="rounded-xl border border-line p-4">
              <figcaption className="mb-3 text-sm font-semibold">{ch.title}</figcaption>
              <Donut size={150} thickness={20} label={ch.title} slices={ch.slices}>
                <div><div className="hint">{d.total}</div><div className="font-semibold"><DisplayMoney currency={a.currency} value={ch.total} digits={0} /></div></div>
              </Donut>
              <ul className="mt-3 space-y-1.5 text-sm">
                {ch.slices.map((s) => (
                  <li key={s.label} className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    <span className="hint">{Math.round((s.value / ch.total) * 100)}%</span>
                    <DisplayMoney currency={a.currency} value={s.value} digits={0} className="w-20 text-right" />
                  </li>
                ))}
              </ul>
            </figure>
          ))}
        </div>
      ) : null}

      {rows.length === 0 ? <div className="mt-3"><Empty>{d.empty}</Empty></div> : (
        <ul className="mt-3 divide-y divide-line">
          {rows.map(({ x, signed, label, icon, cat }) => (
            <li key={x.id} className="flex items-center gap-3 py-2.5">
              <span className="avatar" aria-hidden>
                {icon === "transfer" ? <Icon name="transactions" /> : icon === "card" ? <Icon name="card" /> : <CategoryIcon icon={cat?.icon} className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{x.note || label}</div>
                <div className="truncate hint">{formatDate(locale, x.date)}{x.note ? ` · ${label}` : ""}</div>
              </div>
              <DisplayMoney currency={a.currency} value={signed} signed className="text-sm font-medium whitespace-nowrap" />
            </li>
          ))}
        </ul>
      )}
      <Link className="link mt-3 inline-block text-sm" href={`${PATHS.TRANSACTIONS}?m=${month}`}>{d.all}</Link>
    </Drawer>
  );
}
