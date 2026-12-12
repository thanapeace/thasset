import { Modal } from "@/components/Modal";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { SubmitButton } from "@/components/SubmitButton";
import { Empty, Field, PageHeader, Section, Stat } from "@/components/ui";
import { installmentsByYear } from "@thasset/core";
import type { CardRow, CashflowMonth, LoanRow, RetirementPlan } from "@thasset/shared";
import { deleteLoan, saveLoan } from "@/app/api/loans/actions/loan.action";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { loansMessages } from "@/containers/loans/messages";
import { common, formatDate } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { Input, Select } from "@/components/Field";

const year = (iso: string) => Number(iso.slice(0, 4));

export async function LoansContainer({ sp }: { sp: { edit?: string } }) {
  const [locale, t, c0] = await Promise.all([getLocale(), getMessages(loansMessages), getMessages(common)]);
  const [ls, cards, plan, flow] = await Promise.all([
    api.get<LoanRow[]>(API.LOANS.LIST(true)),
    api.get<CardRow[]>(API.CARDS.LIST()),
    api.get<RetirementPlan>(API.RETIREMENT.PLAN),
    api.get<CashflowMonth[]>(API.TRANSACTIONS.CASHFLOW(3)),
  ]);
  const editing = sp.edit ? ls.find((l) => l.id === Number(sp.edit)) : undefined;
  const active = ls.filter((l) => !l.status.done && !l.archived);
  const monthly = active.reduce((s, l) => s + l.status.payment, 0);
  const balance = active.reduce((s, l) => s + l.status.balance, 0);
  const interestLeft = active.reduce((s, l) => s + l.status.remainingInterest, 0);
  const avgIncome = flow.reduce((s, r) => s + r.income, 0) / Math.max(1, flow.filter((r) => r.income > 0).length);
  const dsr = avgIncome > 0 ? monthly / avgIncome : null;
  const age = new Date().getFullYear() - plan.birthYear;
  const lastEnd = active.map((l) => l.status.lastPaymentDate).filter((d): d is string => Boolean(d)).sort((a, b) => b.localeCompare(a))[0] ?? null;
  const yearsToRetire = Math.max(0, plan.retireAge - age);
  const byYear = installmentsByYear(active, Math.min(yearsToRetire, 40));

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        <ActionForm key={editing?.id ?? "new"} action={saveLoan} resetOnSuccess={!editing} className="grid-fluid-4" data-testid="loan-form">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <Field label={t.form.name}><Input className="input" name="name" defaultValue={editing?.name} placeholder={t.form.namePlaceholder} required /></Field>
          <Field label={t.form.kind}>
            <Select className="input" name="kind" defaultValue={editing?.kind ?? "home"}>
              {Object.entries(t.kind).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label={t.form.lender}><Input className="input" name="lender" defaultValue={editing?.lender ?? ""} placeholder={c0.eg("KTB, KTC")} /></Field>
          <Field label={t.form.card}>
            <Select className="input" name="cardId" defaultValue={editing?.cardId ?? ""}>
              <option value="">{t.form.noCard}</option>
              {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label={t.form.principal}><Input className="input num" name="principal" inputMode="decimal" defaultValue={editing ? Number(editing.principal) : ""} placeholder="30000" required /></Field>
          <Field label={t.form.rate}><Input className="input num" name="annualRate" inputMode="decimal" defaultValue={editing ? Number(editing.annualRate) * 100 : ""} placeholder={t.form.ratePlaceholder} /></Field>
          <Field label={t.form.method}>
            <Select className="input" name="method" defaultValue={editing?.method ?? "reducing"}>
              <option value="reducing">{t.form.reducing}</option>
              <option value="flat">{t.form.flat}</option>
            </Select>
          </Field>
          <Field label={t.form.term}><Input className="input num" name="termMonths" type="number" min={1} max={480} defaultValue={editing?.termMonths ?? ""} placeholder="12" required /></Field>
          <Field label={t.form.firstPayment}><Input className="input" type="date" name="firstPaymentDate" defaultValue={editing?.firstPaymentDate ?? ""} /></Field>
          <Field label={t.form.paymentOverride}><Input className="input num" name="paymentOverride" inputMode="decimal" defaultValue={editing?.paymentOverride ? Number(editing.paymentOverride) : ""} placeholder={t.form.paymentOverridePlaceholder} /></Field>
          <Field label={t.form.note} className="sm:col-span-2"><Input className="input" name="note" defaultValue={editing?.note ?? ""} placeholder={t.form.notePlaceholder} /></Field>
          <div className="form-actions"><SubmitButton>{editing ? t.form.saveEdit : t.form.add}</SubmitButton></div>
        </ActionForm>
    </>
  );
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="mb-4 grid-fluid-4">
        <Stat highlight label={t.stats.monthly}><DisplayMoney value={monthly} /></Stat>
        <Stat label={t.stats.dsr} hint={dsr === null ? t.stats.dsrNoIncome : dsr > 0.4 ? t.stats.dsrOver : t.stats.dsrOk}>
          {dsr === null ? "–" : <Pct value={dsr} digits={0} />}
        </Stat>
        <Stat label={t.stats.balance} hint={<>{t.stats.interestLeft} <DisplayMoney value={interestLeft} digits={0} /></>}><DisplayMoney value={balance} /></Stat>
        <Stat label={t.stats.debtFree} hint={lastEnd ? t.stats.debtFreeAge(age + Math.max(0, year(lastEnd) - new Date().getFullYear())) : undefined}>{lastEnd ? formatDate(locale, lastEnd, { month: "short", year: "numeric" }) : "–"}</Stat>
      </div>

      <Section title={t.add} className="mb-4">
        {form(undefined)}
      </Section>
      {editing ? (
        <Modal title={t.editing(editing.name)} closeHref={PATHS.LOANS} closeLabel={c0.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      <Section title={t.list.title} className="mb-4">
        {ls.length === 0 ? <Empty>{t.list.empty}</Empty> : (
          <div className="table-scroll">
            <table className="rtable w-full md:min-w-table-xl">
              <thead><tr>
                <th className="th">{t.list.item}</th><th className="th text-right">{t.list.payment}</th><th className="th text-right">{t.list.term}</th>
                <th className="th text-right">{t.list.balance}</th><th className="th text-right">{t.list.interestLeft}</th><th className="th">{t.list.lastPayment}</th><th className="th">{t.list.status}</th><th className="th" />
              </tr></thead>
              <tbody>
                {ls.map((l) => {
                  const endAge = l.status.lastPaymentDate ? age + (year(l.status.lastPaymentDate) - new Date().getFullYear()) : null;
                  const status = !l.firstPaymentDate ? t.list.needFirstDate : l.status.done ? t.list.done : endAge !== null && endAge > plan.retireAge ? t.list.pastRetirement : t.list.active;
                  return (
                    <tr key={l.id} className={`border-t border-line ${l.status.done ? "text-ink-3" : ""}`}>
                      <td className="td"><div className="font-medium">{l.name}</div><div className="hint">{t.kind[l.kind]}{l.lender ? ` · ${l.lender}` : ""} · {Number(l.annualRate) ? <Pct value={Number(l.annualRate)} /> : "0%"} {l.method === "flat" ? "flat" : ""}</div></td>
                      <td data-label={t.list.payment} className="td-num"><DisplayMoney value={l.status.payment} /></td>
                      <td data-label={t.list.term} className="td-num num">{l.status.paid}/{l.termMonths}</td>
                      <td data-label={t.list.balance} className="td-num"><DisplayMoney value={l.status.balance} /></td>
                      <td data-label={t.list.interestLeft} className="td-num"><DisplayMoney value={l.status.remainingInterest} /></td>
                      <td data-label={t.list.lastPayment} className="td">{formatDate(locale, l.status.lastPaymentDate, { month: "short", year: "2-digit" })}{endAge !== null ? <span className="hint"> ({t.list.age(endAge)})</span> : null}</td>
                      <td data-label={t.list.status} className="td text-xs">{status}</td>
                      <td className="td-num">
                        <Link href={`${PATHS.LOANS}?edit=${l.id}`} className="btn-sm">{c0.edit}</Link>{" "}
                        <DeleteButton action={deleteLoan} id={l.id} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {active.length ? (
        <Section title={t.byYear.title}>
          <div className="table-scroll">
            <table className="w-full min-w-table-sm">
              <thead><tr><th className="th">{t.byYear.year}</th><th className="th">{t.byYear.age}</th><th className="th text-right">{t.byYear.monthly}</th><th className="th text-right">{t.byYear.freed}</th></tr></thead>
              <tbody>
                {byYear.map((m, y) => (y === 0 || m !== byYear[y - 1]) ? (
                  <tr key={y} className="border-t border-line">
                    <td className="td num">{y}</td><td className="td num">{age + y}</td>
                    <td className="td-num"><DisplayMoney value={m} digits={0} /></td>
                    <td className="td-num"><DisplayMoney value={byYear[0]! - m} digits={0} /></td>
                  </tr>
                ) : null)}
              </tbody>
            </table>
          </div>
          <p className="mt-2 hint">{t.byYear.note}</p>
        </Section>
      ) : null}
    </>
  );
}
