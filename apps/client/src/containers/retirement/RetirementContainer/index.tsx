import { ActionForm } from "@/components/ActionForm";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { ProjectionChart, type ProjectionPoint } from "@/components/ProjectionChart";
import { SubmitButton } from "@/components/SubmitButton";
import { Field, PageHeader, Section, Stat } from "@/components/ui";
import { RETIREMENT_PLAN_DEFAULTS, type RetirementProjection } from "@thasset/shared";
import { savePlan } from "@/app/api/retirement/actions/retirement.action";
import { API } from "@/constants/api";
import { api } from "@/libs/api";
import { retirementMessages } from "@/containers/retirement/messages";
import { getLocale, getMessages } from "@/i18n/server";
import Link from "next/link";
import { PATHS } from "@/constants/path";
import { intlTag } from "@/i18n";
import { Input } from "@/components/Field";

const pct = (v: string) => String(+(Number(v) * 100).toFixed(4));

export async function RetirementContainer() {
  const [t, locale] = await Promise.all([getMessages(retirementMessages), getLocale()]);
  const fmt = new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 });
  const { plan, currentAge, result: r, breakdown, assumptions: a } = await api.get<RetirementProjection>(API.RETIREMENT.PROJECTION);
  const inflation = Number(plan.inflation);
  // never saved: empty fields with the defaults as placeholders (the projection already uses those defaults)
  const saved = plan.savedAt != null;
  const D = RETIREMENT_PLAN_DEFAULTS;
  const points: ProjectionPoint[] = r.rows.map((row) => ({
    age: row.age,
    balance: row.balance,
    phase: row.phase,
    target: row.year <= r.yearsToRetire ? r.target * Math.pow(1 + inflation, row.year) : null,
  }));
  const reached = r.reachTargetAge !== null;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle(currentAge, r.yearsToRetire, r.yearsInRetirement)} />
      <div className={`mb-4 rounded-2xl border p-4 text-sm ${reached ? "border-pos/40 bg-pos/5" : "border-warn/40 bg-warn/5"}`}>
        {reached
          ? <>{t.reachedPrefix}<b>{r.reachTargetAge}</b>{t.reachedSuffix}{r.runsOutAge === null ? t.lastsToLifeExpectancy : t.butRunsOut(r.runsOutAge)}</>
          : <>{t.notReachedPrefix}<b><DisplayMoney value={r.extraMonthlyNeeded} digits={0} /></b>{t.notReachedSuffix}{r.runsOutAge !== null ? t.runsOutOnPlan(r.runsOutAge) : ""}</>}
      </div>

      <div className="mb-4 grid-fluid-4">
        <Stat highlight label={t.stats.target} hint={<>{t.stats.atRetirement} <DisplayMoney value={r.targetAtRetire} digits={0} /></>}><DisplayMoney value={r.target} digits={0} /></Stat>
        <Stat label={t.stats.current} hint={<>{t.stats.progress} <Pct value={r.progress} digits={0} /></>}><DisplayMoney value={r.rows[0]!.balance} digits={0} /></Stat>
        <Stat label={t.stats.projected} hint={<>{t.stats.inTodayMoney} <DisplayMoney value={r.projectedAtRetireReal} digits={0} /></>}><DisplayMoney value={r.projectedAtRetire} digits={0} /></Stat>
        <Stat label={r.gapAtRetire > 0 ? t.stats.shortfall : t.stats.surplus}><DisplayMoney value={Math.abs(r.gapAtRetire)} digits={0} /></Stat>
      </div>

      <Section title={t.chartTitle} className="mb-4">
        <ProjectionChart points={points} retireAge={plan.retireAge} />
      </Section>

      <div className="layout-split">
        <Section title={t.plan.title}>
          <ActionForm action={savePlan} resetOnSuccess={false} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="plan-form">
            <Field label={t.plan.birthYear}><Input className="input num" name="birthYear" defaultValue={saved ? plan.birthYear : undefined} placeholder={String(D.birthYear)} /></Field>
            <Field label={t.plan.retireAge}><Input className="input num" name="retireAge" type="number" defaultValue={saved ? plan.retireAge : undefined} placeholder={String(D.retireAge)} /></Field>
            <Field label={t.plan.lifeExpectancy}><Input className="input num" name="lifeExpectancy" type="number" defaultValue={saved ? plan.lifeExpectancy : undefined} placeholder={String(D.lifeExpectancy)} /></Field>
            <Field label={t.plan.inflation}><Input className="input num" name="inflation" inputMode="decimal" defaultValue={saved ? pct(plan.inflation) : undefined} placeholder={String(D.inflation)} /></Field>
            <Field label={t.plan.monthlyExpense}><Input className="input num" name="monthlyExpense" inputMode="decimal" defaultValue={saved ? Number(plan.monthlyExpense) : undefined} placeholder={String(D.monthlyExpense)} /></Field>
            <Field label={t.plan.lumpSum}><Input className="input num" name="lumpSum" inputMode="decimal" defaultValue={saved ? Number(plan.lumpSum) : undefined} placeholder={String(D.lumpSum)} /></Field>
            <div className="flex items-end justify-end sm:col-span-2 lg:col-span-3"><SubmitButton>{t.plan.save}</SubmitButton></div>
          </ActionForm>
          <p className="mt-3 hint">{t.plan.restFromData}</p>
        </Section>
        <Section title={t.assets.title}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-ink-2">{t.assets.accounts}</dt><dd><DisplayMoney value={breakdown.fromAccounts} digits={0} /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">{t.assets.holdings}</dt><dd><DisplayMoney value={breakdown.fromHoldings} digits={0} /></dd></div>
            <div className="flex justify-between border-t border-line pt-2 font-medium"><dt>{t.assets.total}</dt><dd><DisplayMoney value={r.rows[0]!.balance} digits={0} /></dd></div>
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-ink-3">{t.assets.method}</p>
        </Section>
      </div>

      <Section title={t.data.title} className="mt-4">
        <dl className="grid-fluid-2 text-sm">
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.saving}<DisplayMoney value={a.saving.monthly} digits={0} /></dt>
            <dd className="mt-1 hint">{a.saving.basis === "cashflow" ? t.data.savingCashflow(a.saving.months) : a.saving.basis === "dca" ? t.data.savingDca : t.data.savingNone}</dd>
          </div>
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.growth}<Pct value={a.savingGrowth.rate} digits={1} /></dt>
            <dd className="mt-1 hint">{a.savingGrowth.basis === "salary" ? t.data.growthSalary : t.data.growthDefault}</dd>
          </div>
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.pre}<Pct value={a.preReturn} /></dt>
            <dd className="mt-1 hint">{a.preBasis > 0 ? t.data.preHow(fmt.format(a.preBasis)) : t.data.preNone}</dd>
          </div>
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.post}<Pct value={a.postReturn} /></dt>
            <dd className="mt-1 hint">{a.fixed12.median !== null ? t.data.postHow(`${(a.fixed12.median * 100).toFixed(3)}%`, a.fixed12.count) : t.data.postNone}</dd>
          </div>
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.income}<DisplayMoney value={a.monthlyIncome} digits={0} /></dt>
            <dd className="mt-1 space-y-0.5 text-ink-2">
              <div className="flex justify-between gap-3">{a.pension.monthly > 0 ? t.data.pension(a.pension.years) : t.data.noPension}<DisplayMoney value={a.pension.monthly} digits={0} /></div>
              <div className="flex justify-between gap-3">{t.data.rent}<DisplayMoney value={a.rent} digits={0} /></div>
              <p className="hint">{t.data.incomeHow}</p>
            </dd>
          </div>
          <div>
            <dt className="flex justify-between gap-3 font-medium">{t.data.pvd}<DisplayMoney value={a.pvdMonthly} digits={0} /></dt>
            <dd className="mt-1 hint">{t.data.pvdHow}</dd>
            <p className="mt-2 hint">✓ {t.data.installments}</p>
          </div>
        </dl>
        <p className="mt-3 text-sm text-ink-2">
          {t.data.edit} <Link className="underline hover:text-ink" href={PATHS.TRANSACTIONS}>{t.data.editTxns}</Link> · <Link className="underline hover:text-ink" href={PATHS.TAX}>{t.data.editTax}</Link> · <Link className="underline hover:text-ink" href={PATHS.INVESTMENTS}>{t.data.editInvest}</Link>
        </p>
      </Section>

      <details className="card card-pad mt-6">
        <summary className="cursor-pointer text-sm font-semibold">{t.yearly.title}</summary>
        <div className="table-scroll mt-3">
          <table className="w-full min-w-table-md">
            <thead><tr><th className="th">{t.yearly.age}</th><th className="th">{t.yearly.phase}</th><th className="th text-right">{t.yearly.contribution}</th><th className="th text-right">{t.yearly.withdrawal}</th><th className="th text-right">{t.yearly.balance}</th><th className="th text-right">{t.yearly.real}</th></tr></thead>
            <tbody>{r.rows.map((row) => (
              <tr key={row.year} className="border-t border-line">
                <td className="td num">{row.age}</td><td className="td text-xs text-ink-2">{row.phase === "saving" ? t.yearly.saving : t.yearly.retired}</td>
                <td className="td-num"><DisplayMoney value={row.contribution} digits={0} /></td><td className="td-num"><DisplayMoney value={row.withdrawal} digits={0} /></td>
                <td className="td-num"><DisplayMoney value={row.balance} digits={0} /></td><td className="td-num text-ink-2"><DisplayMoney value={row.balanceReal} digits={0} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}
