"use client";

import { useForm } from "react-hook-form";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { saveTransaction } from "@/app/api/transactions/actions/transaction.action";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { transactionsMessages } from "../messages";
import { Input, Select } from "@/components/Field";

type Opt = { id: number; name: string };
/** a card, and whether it has a cash / loan line */
type CardOpt = Opt & { hasCash: boolean };
type Cat = { id: number; name: string; kind: "income" | "expense"; icon: string };
export type TxnInitial = {
  id: number; kind: "income" | "expense" | "transfer" | "card_payment"; date: string; amount: string;
  accountId: number | null; cardId: number | null; cardLine?: "credit" | "cash"; toAccountId: number | null; categoryId: number | null; note: string | null;
};

const KINDS = ["expense", "income", "transfer", "card_payment"] as const;

export function TxnForm({ accounts, cards, categories, initial, today }: {
  accounts: Opt[]; cards: CardOpt[]; categories: Cat[]; initial?: TxnInitial; today: string;
}) {
  const t = useMessages(transactionsMessages).form;
  const cm = useMessages(common);
  const form = useForm<{ kind: TxnInitial["kind"]; repeat: boolean; date: string }>({ defaultValues: { kind: initial?.kind ?? "expense", repeat: false, date: initial?.date ?? today } });
  const kind = form.watch("kind");
  // a new transfer can repeat every month (a standing transfer, with an optional end date)
  const repeat = !initial && kind === "transfer" && form.watch("repeat");
  const date = form.watch("date");
  const r = useMessages(transactionsMessages).recurring;
  // "a:" bank account · "c:" credit card · "k:" a card's cash / loan line
  const cardKey = (id: number | null, line?: string) => `${line === "cash" ? "k" : "c"}:${id}`;
  const source = initial
    ? initial.kind === "card_payment" ? `a:${initial.accountId}`
      : initial.cardId ? cardKey(initial.cardId, initial.cardLine) : `a:${initial.accountId}`
    : "";
  const cashCards = cards.filter((c) => c.hasCash);
  const cats = categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  return (
    <ActionForm form={form} keep={["kind"]} action={saveTransaction} resetOnSuccess={!initial} className="space-y-3" data-testid="txn-form">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" {...form.register("kind")} />
      <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
        {KINDS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => form.setValue("kind", k, { shouldDirty: true })}
            className={`rounded-md px-3 py-1.5 text-sm ${kind === k ? "bg-surface font-medium shadow-sm" : "text-ink-2"}`}>
            {t.kinds[k]}
          </button>
        ))}
      </div>
      <div className="grid-fluid-4">
        <Field label={repeat ? r.firstDate : t.date}><Input className="input" type="date" name="date" defaultValue={initial?.date ?? today} required /></Field>
        <Field label={t.amount}><Input className="input num" name="amount" inputMode="decimal" defaultValue={initial ? Number(initial.amount) : ""} placeholder="100" required autoFocus={!initial} /></Field>
        <Field label={t.source[kind]}>
          <Select className="input" name="source" defaultValue={source} required>
            <option value="" disabled>{t.choose}</option>
            <optgroup label={t.accounts}>{accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>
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
            <Select className="input" name="toAccountId" defaultValue={initial?.toAccountId ?? ""} required>
              <option value="" disabled>{t.choose}</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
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
      {!initial && kind === "transfer" ? (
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
