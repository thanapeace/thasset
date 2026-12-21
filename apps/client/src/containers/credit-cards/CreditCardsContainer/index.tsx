import { Modal } from "@/components/Modal";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { SubmitButton } from "@/components/SubmitButton";
import { BankDot, Empty, Field, PageHeader, Section, Stat } from "@/components/ui";
import type { CardRow, Institution, PayoffPlan } from "@thasset/shared";
import { PayStatement } from "@/containers/credit-cards/PayStatement";
import { deleteCard, saveCard, toggleArchiveCard } from "@/app/api/credit-cards/actions/credit-card.action";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { creditCardsMessages } from "@/containers/credit-cards/messages";
import { common, formatDate } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { Input, Select } from "@/components/Field";

export async function CreditCardsContainer({ sp }: { sp: { edit?: string } }) {
  const [locale, t, c0] = await Promise.all([getLocale(), getMessages(creditCardsMessages), getMessages(common)]);
  const [cards, inst] = await Promise.all([api.get<CardRow[]>(API.CARDS.LIST(true)), api.get<Institution[]>(API.INSTITUTIONS.ROOT)]);
  const active = cards.filter((c) => !c.archived);
  const editing = sp.edit ? cards.find((c) => c.id === Number(sp.edit)) : undefined;
  const owed = active.reduce((s, c) => s + c.outstanding + c.cashOutstanding, 0);
  const inst2 = active.reduce((s, c) => s + c.installmentMonthly, 0);
  const limit = active.reduce((s, c) => s + Number(c.creditLimit), 0);
  const soonest = [...active].filter((c) => c.outstanding > 0).sort((a, b) => a.nextDue.dueDate.localeCompare(b.nextDue.dueDate))[0];

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        <ActionForm key={editing?.id ?? "new"} action={saveCard} resetOnSuccess={!editing} className="grid-fluid-4" data-testid="card-form">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <Field label={t.form.name}><Input className="input" name="name" defaultValue={editing?.name} placeholder={t.form.namePlaceholder} required /></Field>
          <Field label={t.form.issuer}>
            <Select className="input" name="institutionId" defaultValue={editing?.institutionId ?? ""}>
              <option value="">{t.form.unspecified}</option>
              {inst.map((i) => <option key={i.id} value={i.id}>{i.nameTh}</option>)}
            </Select>
          </Field>
          <Field label={t.form.limit}><Input className="input num" name="creditLimit" inputMode="decimal" defaultValue={editing ? Number(editing.creditLimit) : ""} placeholder="50000" required /></Field>
          <Field label={t.form.statementDay}><Input className="input num" name="statementDay" type="number" min={1} max={31} defaultValue={editing?.statementDay ?? 25} /></Field>
          <Field label={t.form.dueDay}><Input className="input num" name="dueDay" type="number" min={1} max={31} defaultValue={editing?.dueDay ?? 10} /></Field>
          <Field label={t.form.openingBalance}><Input className="input num" name="openingBalance" inputMode="decimal" defaultValue={editing && Number(editing.openingBalance) ? Number(editing.openingBalance) : ""} placeholder="10000" /></Field>
          <Field label={t.form.rate}>
            <Input className="input num" name="interestRate" inputMode="decimal" defaultValue={editing ? Number(editing.interestRate) * 100 : 16} />
            <span className="mt-1 block hint">{t.form.rateHint}</span>
          </Field>
          <div className="col-span-full mt-1 border-t border-line pt-3">
            <h3 className="text-base font-semibold">{t.form.cashTitle}</h3>
            <p className="hint">{t.form.cashHint}</p>
          </div>
          <Field label={t.form.cashLimit}><Input className="input num" name="cashLimit" inputMode="decimal" defaultValue={editing && Number(editing.cashLimit) ? Number(editing.cashLimit) : ""} placeholder="30000" /></Field>
          <Field label={t.form.cashRate}>
            <Input className="input num" name="cashRate" inputMode="decimal" defaultValue={editing ? Number(editing.cashRate) * 100 : 25} />
            <span className="mt-1 block hint">{t.form.cashRateHint}</span>
          </Field>
          <Field label={t.form.cashMin}>
            <Input className="input num" name="cashMinPercent" inputMode="decimal" defaultValue={editing ? Number(editing.cashMinPercent) * 100 : 3} />
            <span className="mt-1 block hint">{t.form.cashMinHint}</span>
          </Field>
          <Field label={t.form.cashOpening}><Input className="input num" name="cashOpeningBalance" inputMode="decimal" defaultValue={editing && Number(editing.cashOpeningBalance) ? Number(editing.cashOpeningBalance) : ""} placeholder="10000" /></Field>
          <div className="form-actions"><SubmitButton>{editing ? t.form.saveEdit : t.form.add}</SubmitButton></div>
        </ActionForm>
    </>
  );
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="mb-4 grid-fluid-4">
        <Stat highlight label={t.stats.owed}><DisplayMoney value={owed} /></Stat>
        <Stat label={t.stats.installments}><DisplayMoney value={inst2} /></Stat>
        <Stat label={t.stats.limit}><DisplayMoney value={limit} digits={0} /></Stat>
        <Stat label={t.stats.nextDue} hint={soonest ? soonest.name : undefined}>{soonest ? formatDate(locale, soonest.nextDue.dueDate, { day: "numeric", month: "short" }) : "–"}</Stat>
      </div>

      <Section title={t.add} className="mb-4">
        {form(undefined)}
      </Section>
      {editing ? (
        <Modal title={t.editing(editing.name)} closeHref={PATHS.CREDIT_CARDS} closeLabel={c0.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      {cards.length === 0 ? <Section title={t.list.title}><Empty>{t.list.empty}</Empty></Section> : (
        <div className="grid-fluid-2">
          {cards.map((c) => (
            <section key={c.id} className={`card card-pad ${c.archived ? "opacity-50" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-xs text-ink-2"><BankDot color={c.institution?.color} name={c.institution?.nameTh} /></div>
                </div>
                <div className="text-right">
                  <div className="hint">{t.list.outstanding}</div>
                  <div className="text-lg font-semibold"><DisplayMoney value={c.outstanding} /></div>
                </div>
              </div>
              <div className="mt-3 h-1.5 rounded-full bg-surface-2" title={t.list.utilizationTitle}>
                <div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, c.utilization * 100)}%`, background: c.utilization > 0.7 ? "var(--neg)" : "var(--gradient-primary)" }} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
                <div><dt className="hint">{t.list.available}</dt><dd><DisplayMoney value={c.available} digits={0} /></dd></div>
                <div><dt className="hint">{t.list.utilization}</dt><dd><Pct value={c.utilization} digits={0} /></dd></div>
                <div><dt className="hint">{t.list.cycleSpent}</dt><dd><DisplayMoney value={c.cycleSpent} digits={0} /></dd></div>
                {/* between cut-off and due date: the closed statement still to pay; otherwise the open cycle */}
                <div><dt className="hint">{c.nextDueAmount !== null ? t.list.lastStatement : t.list.nextStatement}</dt><dd>{formatDate(locale, c.nextDue.statementDate)}</dd></div>
                <div><dt className="hint">{t.list.due}</dt><dd>{formatDate(locale, c.nextDue.dueDate)}</dd></div>
                {c.nextDueAmount !== null ? <div><dt className="hint">{t.list.dueAmount}</dt><dd>{c.nextDueAmount > 0 ? <DisplayMoney value={c.nextDueAmount} digits={0} /> : <span className="text-pos">{t.list.paid}</span>}</dd></div> : null}
                <div><dt className="hint">{t.list.installment}</dt><dd><DisplayMoney value={c.installmentMonthly} digits={0} /></dd></div>
              </dl>
              {!c.archived && c.nextDueAmount !== null && (c.nextDueAmount > 0 || c.paidStatementDate === c.nextDue.statementDate) ? (
                <PayStatement
                  cardId={c.id} statementDate={c.nextDue.statementDate}
                  marked={c.nextDueAmount === 0}
                  label={c.nextDueAmount === 0 ? t.list.pay.undo : t.list.pay.button}
                  note={c.nextDueAmount === 0 ? t.list.pay.markedNote : t.list.pay.note}
                />
              ) : null}
              <PlanBox title={t.list.creditLine} plan={c.creditPlan} t={t.list} />
              {c.cashPlan ? (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{t.list.cashLine}</span>
                    <span><DisplayMoney value={c.cashOutstanding} /> <span className="hint">/ <DisplayMoney value={Number(c.cashLimit)} digits={0} /></span></span>
                  </div>
                  <PlanBox title={null} plan={c.cashPlan} t={t.list} />
                </div>
              ) : null}
              {c.loans.length ? (
                <ul className="mt-3 space-y-1 border-t border-line pt-2 text-xs text-ink-2">
                  {c.loans.map((l) => <li key={l.id} className="flex justify-between"><span>{l.name} · {t.list.remaining(l.status.remaining)}</span><DisplayMoney value={l.status.payment} /></li>)}
                </ul>
              ) : null}
              <div className="mt-3 flex justify-end gap-1">
                <Link href={`${PATHS.CREDIT_CARDS}?edit=${c.id}`} className="btn-sm">{c0.edit}</Link>
                <form action={toggleArchiveCard}><input type="hidden" name="id" value={c.id} /><button className="btn-sm">{c.archived ? t.list.reopen : t.list.cancelCard}</button></form>
                <DeleteButton action={deleteCard} id={c.id} confirmText={t.list.confirmDelete(c.name)} />
              </div>
            </section>
          ))}
        </div>
      )}
      <p className="mt-4 hint">{t.note}</p>
    </>
  );
}

type ListLabels = (typeof creditCardsMessages)["th"]["list"];

/** What paying only the minimum costs (BOT rules): this month's interest, months to clear, interest in total. */
function PlanBox({ title, plan, t }: { title: string | null; plan: PayoffPlan; t: ListLabels }) {
  if (plan.minPayment === 0) return title ? <p className="mt-3 hint">{t.paidInFull}</p> : null;
  return (
    <div className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs">
      <div className="mb-1 font-medium text-ink-2">{title ? `${title} · ` : ""}{t.ifMin(`${Math.round(plan.minPercent * 100)}%`)}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
        <div><dt className="text-ink-3">{t.minPay}</dt><dd className="num"><DisplayMoney value={plan.minPayment} digits={0} /></dd></div>
        <div><dt className="text-ink-3">{t.interestMonth}</dt><dd className="num text-neg"><DisplayMoney value={plan.monthlyInterest} digits={0} /></dd></div>
        <div><dt className="text-ink-3">{t.payoff}</dt><dd>{plan.months === null ? t.never : t.months(plan.months)}</dd></div>
        <div><dt className="text-ink-3">{t.totalInterest}</dt><dd className="num text-neg"><DisplayMoney value={plan.totalInterest} digits={0} /></dd></div>
      </dl>
    </div>
  );
}
