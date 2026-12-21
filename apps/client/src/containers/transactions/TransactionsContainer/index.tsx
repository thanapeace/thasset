import { Modal } from "@/components/Modal";
import Link from "next/link";
import { LoadMore } from "@/components/LoadMore";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { num, noNegZero } from "@thasset/core";
import type { AccountRow, CardRow, Category, CategoryTotal, RecurringTransfer, Transaction } from "@thasset/shared";
import { deleteRecurring, deleteTransaction } from "@/app/api/transactions/actions/transaction.action";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { TxnForm } from "@/containers/transactions/TxnForm";
import { RecurringForm } from "@/containers/transactions/RecurringForm";
import { api } from "@/libs/api";
import { todayISO } from "@/utils/date";
import { Donut, chartColor } from "@/components/charts";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Icon } from "@/components/Icon";
import { common, formatDate, formatMonth } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { transactionsMessages } from "../messages";
import { Input } from "@/components/Field";
import { FilterForm } from "@/components/FilterForm";

function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** rows per scroll step */
const PAGE = 50;

export async function TransactionsContainer({ sp }: { sp: { m?: string; edit?: string; rec?: string; q?: string; n?: string } }) {
  const locale = await getLocale();
  const t = await getMessages(transactionsMessages);
  const cm = await getMessages(common);
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const [txns, accs, cards, cats, byCat, recurring] = await Promise.all([
    api.get<Transaction[]>(API.TRANSACTIONS.LIST(month)),
    api.get<AccountRow[]>(API.ACCOUNTS.LIST(true)),
    api.get<CardRow[]>(API.CARDS.LIST(true)),
    api.get<Category[]>(API.CATEGORIES.LIST(true)),
    api.get<CategoryTotal[]>(API.TRANSACTIONS.EXPENSE_BY_CATEGORY(month)),
    api.get<RecurringTransfer[]>(API.RECURRING.ROOT),
  ]);
  const accName = new Map(accs.map((a) => [a.id, a.name]));
  const cardName = new Map(cards.map((c) => [c.id, c.name]));
  const catBy = new Map(cats.map((c) => [c.id, c]));
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = q ? txns.filter((t) => (t.note ?? "").toLowerCase().includes(q) || (t.categoryId && catBy.get(t.categoryId)?.name.toLowerCase().includes(q))) : txns;
  // month totals in THB (an account in another currency counts at its THB value)
  const thb = (t: Transaction) => num(t.amountThb ?? t.amount);
  const income = txns.filter((t) => t.kind === "income").reduce((s, t) => s + thb(t), 0);
  const expense = txns.filter((t) => t.kind === "expense").reduce((s, t) => s + thb(t), 0);
  const accCur = new Map(accs.map((a) => [a.id, a.currency]));
  // infinite scroll: PAGE more rows each time the end of the list comes into view
  const shown = Math.min(rows.length, Math.max(PAGE, Number(sp.n) || PAGE));
  const nextHref = shown < rows.length
    ? `${PATHS.TRANSACTIONS}?${new URLSearchParams({ m: month, ...(sp.q ? { q: sp.q } : {}), n: String(shown + PAGE) })}`
    : null;
  const editing = sp.edit ? txns.find((t) => t.id === Number(sp.edit)) : undefined;
  const activeAccs = accs.filter((a) => !a.archived || a.id === editing?.accountId || a.id === editing?.toAccountId);
  const activeCards = cards.filter((c) => !c.archived || c.id === editing?.cardId);
  const editingRec = sp.rec ? recurring.find((x) => x.id === Number(sp.rec)) : undefined;
  // running ones first (soonest next date), ended ones last
  const recSorted = [...recurring].sort((a, b) => (a.nextDate ?? "9999").localeCompare(b.nextDate ?? "9999"));
  const r = t.recurring;
  /** where a schedule's money moves: "A → B" for a transfer, otherwise the account or card */
  const recFrom = (x: RecurringTransfer) => x.kind === "transfer"
    ? `${accName.get(x.accountId!) ?? "?"} → ${accName.get(x.toAccountId!) ?? "?"}`
    : x.cardId ? t.card(cardName.get(x.cardId) ?? "?") : accName.get(x.accountId!) ?? "?";
  const recTitle = (x: RecurringTransfer) => x.kind === "transfer" ? recFrom(x) : (x.categoryId ? catBy.get(x.categoryId)?.name : null) ?? t.form.kinds[x.kind];

  function describe(x: (typeof txns)[number]) {
    const card = (id: number) => x.cardLine === "cash" ? t.form.cashLine(cardName.get(id) ?? "?") : cardName.get(id) ?? "?";
    if (x.kind === "transfer") return `${x.cardId ? card(x.cardId) : accName.get(x.accountId!) ?? "?"} → ${accName.get(x.toAccountId!) ?? "?"}`;
    if (x.kind === "card_payment") return `${accName.get(x.accountId!) ?? "?"} → ${card(x.cardId!)}`;
    return x.cardId ? t.card(card(x.cardId)) : accName.get(x.accountId!) ?? "?";
  }

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        {activeAccs.length === 0 ? <Empty>{t.needAccount.before}<Link className="underline" href={PATHS.ACCOUNTS}>{t.needAccount.link}</Link>{t.needAccount.after}</Empty> : (
          <TxnForm key={editing?.id ?? "new"} today={today} initial={editing}
            accounts={activeAccs.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
            cards={activeCards.map((c) => ({ id: c.id, name: c.name, hasCash: Number(c.cashLimit) > 0 }))}
            categories={cats.filter((c) => !c.archived || c.id === editing?.categoryId)} />
        )}
    </>
  );
  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.monthOf(formatMonth(locale, month))}
        actions={<>
          <Link className="btn-ghost" href={`${PATHS.TRANSACTIONS}?m=${shift(month, -1)}`}>{t.prev}</Link>
          <Link className="btn-ghost" href={`${PATHS.TRANSACTIONS}?m=${today.slice(0, 7)}`}>{t.thisMonth}</Link>
          <Link className="btn-ghost" href={`${PATHS.TRANSACTIONS}?m=${shift(month, 1)}`}>{t.next}</Link>
        </>}
      />
      <div className="mb-4 grid-fluid-3">
        <Stat label={t.income}><span className="text-income"><DisplayMoney value={income} /></span></Stat>
        <Stat label={t.expense}><span className="text-expense"><DisplayMoney value={expense} /></span></Stat>
        <Stat label={t.net} hint={income > 0 ? t.savingRate(noNegZero(((income - expense) / income) * 100, 0).toFixed(0)) : undefined}><DisplayMoney value={income - expense} signed /></Stat>
      </div>

      <Section title={t.newTitle} className="mb-4">
        {form(undefined)}
      </Section>
      {recurring.length ? (
        <Section title={r.title(recurring.length)} className="mb-4">
          <ul className="-my-2 divide-y divide-line">
            {recSorted.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5" data-testid="recurring-row">
                <span className="avatar" aria-hidden>
                  {x.kind === "transfer" ? <Icon name="transactions" /> : <CategoryIcon icon={x.categoryId ? catBy.get(x.categoryId)?.icon : undefined} className="size-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{x.note || recTitle(x)}</div>
                  <div className="truncate hint">
                    {x.note && x.kind !== "transfer" && x.categoryId ? `${catBy.get(x.categoryId)?.name ?? ""} · ` : ""}{`${recFrom(x)} · `}
                    {r.every(r.day(x.day))} · {x.nextDate ? r.next(formatDate(locale, x.nextDate)) : r.ended}
                    {x.endDate ? ` · ${r.until(formatDate(locale, x.endDate))}` : ` · ${r.noEnd}`}
                  </div>
                </div>
                <DisplayMoney value={x.kind === "transfer" ? num(x.amount) : (x.kind === "income" ? 1 : -1) * num(x.amount)} signed={x.kind !== "transfer"} className="text-sm font-medium"
                  currency={x.accountId ? accCur.get(x.accountId) : undefined} />
                <div className="flex shrink-0 basis-full justify-end gap-1 sm:basis-auto">
                  <Link href={`${PATHS.TRANSACTIONS}?m=${month}&rec=${x.id}`} className="btn-sm">{cm.edit}</Link>
                  <DeleteButton action={deleteRecurring} id={x.id} label={r.stop} confirmText={r.stopConfirm} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {editingRec ? (
        <Modal title={r.editTitle} closeHref={`${PATHS.TRANSACTIONS}?m=${month}`} closeLabel={cm.cancel} wide>
          <RecurringForm initial={editingRec}
            accounts={accs.filter((a) => !a.archived || a.id === editingRec.accountId || a.id === editingRec.toAccountId).map((a) => ({ id: a.id, name: a.name }))}
            cards={cards.filter((c) => !c.archived || c.id === editingRec.cardId).map((c) => ({ id: c.id, name: c.name }))}
            categories={cats.filter((c) => !c.archived || c.id === editingRec.categoryId).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))} />
        </Modal>
      ) : null}
      {editing ? (
        <Modal title={t.editTitle} closeHref={`${PATHS.TRANSACTIONS}?m=${month}`} closeLabel={cm.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      <div className="layout-split">
        <Section title={t.list(rows.length)} actions={
          <FilterForm className="flex gap-2"><input type="hidden" name="m" value={month} /><Input className="input h-8 w-40 py-1" name="q" defaultValue={sp.q} placeholder={t.search} /></FilterForm>
        }>
          {rows.length === 0 ? <Empty>{t.empty}</Empty> : (
            <ul className="-my-2 divide-y divide-line">
              {rows.slice(0, shown).map((x) => {
                const cat = x.categoryId ? catBy.get(x.categoryId) : null;
                const sign = x.kind === "income" ? 1 : x.kind === "expense" ? -1 : 0;
                return (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                    <span className="avatar" aria-hidden>
                      {x.kind === "transfer" ? <Icon name="transactions" /> : x.kind === "card_payment" ? <Icon name="card" /> : <CategoryIcon icon={cat?.icon} className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{x.note || cat?.name || (x.kind === "transfer" ? t.transfer : x.kind === "card_payment" ? t.cardPayment : t.uncategorized)}</div>
                      <div className="truncate hint">{formatDate(locale, x.date)} · {describe(x)}{cat && x.note ? ` · ${cat.name}` : ""}</div>
                    </div>
                    {/* in the account's currency; a card charge abroad also shows what was spent */}
                    <span className="text-right">
                      <DisplayMoney value={sign === 0 ? num(x.amount) : sign * num(x.amount)} signed={sign !== 0} className="text-sm font-medium"
                        currency={x.accountId ? accCur.get(x.accountId) : undefined} />
                      {x.foreignCurrency ? <span className="block text-xs"><DisplayMoney value={num(x.foreignAmount)} currency={x.foreignCurrency} /></span> : null}
                      {x.toAmount !== null && x.toAccountId ? <span className="block text-xs">→ <DisplayMoney value={num(x.toAmount)} currency={accCur.get(x.toAccountId)} /></span> : null}
                    </span>
                    <div className="flex shrink-0 basis-full justify-end gap-1 sm:basis-auto">
                      <Link href={`${PATHS.TRANSACTIONS}?m=${month}&edit=${x.id}`} className="btn-sm">{cm.edit}</Link>
                      <DeleteButton action={deleteTransaction} id={x.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {rows.length > PAGE ? <LoadMore next={nextHref} status={cm.shownOf(shown, rows.length)} labels={{ more: cm.loadMore, loading: cm.loadingMore }} /> : null}
        </Section>
        <Section title={t.byCategory}>
          {byCat.length === 0 ? <Empty>–</Empty> : (
            <>
              <Donut size={170} thickness={22} label={t.byCategory}
                slices={byCat.map((c, i) => ({ label: c.category?.name ?? t.uncategorized, value: c.total, color: chartColor(i) }))}>
                <div><div className="hint">{t.expense}</div><div className="font-semibold"><DisplayMoney value={expense} digits={0} /></div></div>
              </Donut>
              <ul className="mt-4 space-y-3">
                {byCat.map((c, i) => (
                  <li key={c.category?.id ?? 0}>
                    <div className="flex justify-between text-sm"><span className="inline-flex items-center gap-1.5"><CategoryIcon icon={c.category?.icon} className="size-4.5" color={chartColor(i)} />{c.category?.name ?? t.uncategorized}</span><DisplayMoney value={c.total} digits={0} /></div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full" style={{ width: `${(c.total / (expense || 1)) * 100}%`, background: chartColor(i) }} /></div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>
    </>
  );
}
