"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { saveTransaction } from "@/app/api/transactions/actions/transaction.action";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { transactionsMessages } from "../messages";
import { Input, Select } from "@/components/Field";
import { MONEY_CURRENCIES } from "@/constants/currency";
import { PATHS } from "@/constants/path";

type Opt = { id: number; name: string };
/** an account and the currency its amounts are in */
type AccOpt = Opt & { currency: string };
/** a card, and whether it has a cash / loan line */
type CardOpt = Opt & { hasCash: boolean };
type Cat = { id: number; name: string; kind: "income" | "expense"; icon: string };
export type TxnInitial = {
  id: number; kind: "income" | "expense" | "transfer" | "card_payment"; date: string; amount: string;
  accountId: number | null; cardId: number | null; cardLine?: "credit" | "cash"; toAccountId: number | null; categoryId: number | null; note: string | null;
  toAmount?: string | null; foreignAmount?: string | null; foreignCurrency?: string | null;
};

const KINDS = ["expense", "income", "transfer", "card_payment", "invest"] as const;

export function TxnForm({ accounts, cards, categories, holdings, initial, today }: {
  accounts: AccOpt[]; cards: CardOpt[]; categories: Cat[]; holdings: Opt[]; initial?: TxnInitial; today: string;
}) {
  const t = useMessages(transactionsMessages).form;
  const cm = useMessages(common);
  // "a:" bank account · "c:" credit card · "k:" a card's cash / loan line
  const cardKey = (id: number | null, line?: string) => `${line === "cash" ? "k" : "c"}:${id}`;
  const source = initial
    ? initial.kind === "card_payment" ? `a:${initial.accountId}`
      : initial.cardId ? cardKey(initial.cardId, initial.cardLine) : `a:${initial.accountId}`
    : "";
  const form = useForm<{ kind: (typeof KINDS)[number]; repeat: boolean; date: string; source: string; toAccountId: string; foreignCurrency: string }>({
    defaultValues: {
      kind: initial?.kind ?? "expense", repeat: false, date: initial?.date ?? today, source,
      toAccountId: initial?.toAccountId ? String(initial.toAccountId) : "", foreignCurrency: initial?.foreignCurrency ?? "THB",
    },
  });
  const kind = form.watch("kind");
  // currencies: an account's entries are in its currency; cards bill in baht, a card charge may be foreign
  const curOf = (key: string) => key.startsWith("a:") ? accounts.find((a) => `a:${a.id}` === key)?.currency ?? "THB" : "THB";
  const src = form.watch("source");
  const fromCur = curOf(src);
  const toCur = kind === "transfer" ? curOf(`a:${form.watch("toAccountId")}`) : fromCur;
  const onCard = src.startsWith("c:") && (kind === "expense" || kind === "income");
  const foreign = onCard ? form.watch("foreignCurrency") : "THB";
  const amountCur = onCard ? foreign : fromCur;
  // card payments: baht accounts only (cards bill in baht)
  const payFrom = kind === "card_payment" ? accounts.filter((a) => a.currency === "THB") : accounts;
  // a new income, expense or transfer can repeat every month (with an optional end date)
  const canRepeat = !initial && kind !== "card_payment" && kind !== "invest";
  // investing is recorded new only: an edit can't undo the units already added
  const kinds = initial ? KINDS.filter((k) => k !== "invest") : KINDS;
  const repeat = canRepeat && form.watch("repeat");
  const date = form.watch("date");
  const r = useMessages(transactionsMessages).recurring;
  const cashCards = cards.filter((c) => c.hasCash);
  const cats = categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  return (
    <ActionForm form={form} keep={["kind"]} action={saveTransaction} resetOnSuccess={!initial} className="space-y-3" data-testid="txn-form">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" {...form.register("kind")} />
      <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
        {kinds.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => form.setValue("kind", k, { shouldDirty: true })}
            className={`rounded-md px-3 py-1.5 text-sm ${kind === k ? "bg-surface font-medium shadow-sm" : "text-ink-2"}`}>
            {t.kinds[k]}
          </button>
        ))}
      </div>
      <div className="grid-fluid-4">
        <Field label={repeat ? r.firstDate : t.date}><Input className="input" type="date" name="date" defaultValue={initial?.date ?? today} required /></Field>
        <Field label={amountCur === "THB" ? t.amount : `${t.amount} (${amountCur})`}>
          <Input className="input num" name="amount" inputMode="decimal" required autoFocus={!initial} placeholder="100"
            defaultValue={initial ? Number(initial.foreignAmount ?? initial.amount) : ""} />
        </Field>
        <Field label={t.source[kind]}>
          <Select className="input" name="source" required>
            <option value="" disabled>{t.choose}</option>
            <optgroup label={t.accounts}>{payFrom.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}{a.currency === "THB" ? "" : ` · ${a.currency}`}</option>)}</optgroup>
            {kind === "expense" || kind === "income" ? (
              <optgroup label={kind === "income" ? t.cardsRefund : t.cards}>{cards.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>
            ) : null}
            {(kind === "expense" || kind === "transfer") && cashCards.length ? (
              <optgroup label={t.cashLines}>{cashCards.map((c) => <option key={c.id} value={`k:${c.id}`}>{t.cashLine(c.name)}</option>)}</optgroup>
            ) : null}
          </Select>
        </Field>
        {kind === "transfer" ? (
          <Field label={t.toAccount}>
            <Select className="input" name="toAccountId" required>
              <option value="" disabled>{t.choose}</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.currency === "THB" ? "" : ` · ${a.currency}`}</option>)}
            </Select>
          </Field>
        ) : kind === "invest" ? (
          <Field label={t.holding}>
            <Select className="input" name="holdingId" defaultValue="" required>
              <option value="" disabled>{t.choose}</option>
              {holdings.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </Select>
            {holdings.length === 0 ? <span className="mt-1 block hint">{t.needHolding.before}<Link className="underline" href={PATHS.INVESTMENTS}>{t.needHolding.link}</Link>{t.needHolding.after}</span> : null}
          </Field>
        ) : kind === "card_payment" ? (
          <Field label={t.cardToPay}>
            <Select className="input" name="cardTarget" defaultValue={initial?.cardId ? cardKey(initial.cardId, initial.cardLine) : ""} required>
              <option value="" disabled>{t.choose}</option>
              {cards.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
              {cashCards.map((c) => <option key={`k${c.id}`} value={`k:${c.id}`}>{t.cashLine(c.name)}</option>)}
            </Select>
          </Field>
        ) : (
          <Field label={t.category}>
            <Select className="input" name="categoryId" defaultValue={initial?.categoryId ?? ""}>
              <option value="">{t.noCategory}</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
      {kind === "invest" ? (
        <>
          <div className="grid-fluid-4">
            <Field label={t.units}>
              <Input className="input num" name="units" inputMode="decimal" />
              <span className="mt-1 block hint">{t.unitsHint}</span>
            </Field>
          </div>
          <p className="hint">{t.investHint}</p>
        </>
      ) : null}
      {kind === "transfer" && toCur !== fromCur ? (
        <div className="grid-fluid-4">
          <Field label={t.toAmount(toCur)}>
            <Input className="input num" name="toAmount" inputMode="decimal" defaultValue={initial?.toAmount ? Number(initial.toAmount) : ""} />
            <span className="mt-1 block hint">{t.convertHint}</span>
          </Field>
        </div>
      ) : null}
      {onCard ? (
        <div className="grid-fluid-4">
          <Field label={t.chargeCurrency}>
            <Select className="input" name="foreignCurrency">
              {MONEY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          {foreign !== "THB" ? (
            <Field label={t.thbBilled}>
              <Input className="input num" name="thbAmount" inputMode="decimal" defaultValue={initial?.foreignAmount ? Number(initial.amount) : ""} />
              <span className="mt-1 block hint">{t.convertHint}</span>
            </Field>
          ) : null}
        </div>
      ) : null}
      {canRepeat ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <Input type="checkbox" name="repeat" />
            <span>{t.repeat}{repeat && /^\d{4}-\d{2}-\d{2}$/.test(date) ? <span className="hint"> · {t.repeatHint(r.day(Number(date.slice(8, 10))))}</span> : null}</span>
          </label>
          {repeat ? (
            <Field label={t.endDate}>
              <Input className="input" type="date" name="endDate" min={date || undefined} />
              <span className="mt-1 block hint">{t.endHint}</span>
            </Field>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.note} className="min-w-60 flex-1"><Input className="input" name="note" defaultValue={initial?.note ?? ""} placeholder={t.notePlaceholder} /></Field>
        <SubmitButton>{initial ? t.saveEdit : cm.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}
