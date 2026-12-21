"use client";

import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { saveRecurring } from "@/app/api/transactions/actions/transaction.action";
import { useMessages } from "@/i18n/client";
import { transactionsMessages } from "../messages";
import { Input, Select } from "@/components/Field";
import type { RecurringTransfer } from "@thasset/shared";

type Opt = { id: number; name: string };
type Cat = { id: number; name: string; kind: "income" | "expense" };

/** Edit a monthly schedule (its type stays): source, destination or category, amount, day, end date, note. */
export function RecurringForm({ initial, accounts, cards, categories }: { initial: RecurringTransfer; accounts: Opt[]; cards: Opt[]; categories: Cat[] }) {
  const m = useMessages(transactionsMessages);
  const t = m.form;
  const r = m.recurring;
  const kind = initial.kind;
  const source = initial.cardId ? `c:${initial.cardId}` : `a:${initial.accountId}`;
  return (
    <ActionForm action={saveRecurring} resetOnSuccess={false} className="space-y-3" data-testid="recurring-form">
      <input type="hidden" name="id" value={initial.id} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="startDate" value={initial.startDate} />
      <p className="text-sm font-medium">{t.kinds[kind]}</p>
      <div className="grid-fluid-4">
        <Field label={t.amount}><Input className="input num" name="amount" inputMode="decimal" defaultValue={Number(initial.amount)} required /></Field>
        <Field label={t.source[kind]}>
          <Select className="input" name="source" defaultValue={source} required>
            <optgroup label={t.accounts}>{accounts.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>
            {kind === "expense" && cards.length ? <optgroup label={t.cards}>{cards.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup> : null}
          </Select>
        </Field>
        {kind === "transfer" ? (
          <Field label={t.toAccount}>
            <Select className="input" name="toAccountId" defaultValue={initial.toAccountId ?? ""} required>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        ) : (
          <Field label={t.category}>
            <Select className="input" name="categoryId" defaultValue={initial.categoryId ?? ""}>
              <option value="">{t.noCategory}</option>
              {categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t.date}>
          <Select className="input" name="day" defaultValue={initial.day}>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{r.day(i + 1)}</option>)}
          </Select>
        </Field>
        <Field label={t.endDate}>
          <Input className="input" type="date" name="endDate" min={initial.startDate} defaultValue={initial.endDate ?? ""} />
          <span className="mt-1 block hint">{t.endHint}</span>
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.note} className="min-w-60 flex-1"><Input className="input" name="note" defaultValue={initial.note ?? ""} placeholder={t.notePlaceholder} /></Field>
        <SubmitButton>{t.saveEdit}</SubmitButton>
      </div>
      <p className="hint">{r.editNote}</p>
    </ActionForm>
  );
}
