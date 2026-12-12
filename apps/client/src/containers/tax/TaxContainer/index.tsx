import type { TaxSummary } from "@thasset/shared";
import { resetTax } from "@/app/api/tax/actions/tax.action";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import Link from "next/link";
import { PageHeader, Section, Stat } from "@/components/ui";
import { PATHS } from "@/constants/path";
import { API } from "@/constants/api";
import { intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { taxMessages } from "../messages";
import { TaxForm } from "../TaxForm";

export async function TaxContainer({ year: asked }: { year?: number }) {
  const thisYear = new Date().getFullYear();
  const [t, locale, s] = await Promise.all([getMessages(taxMessages), getLocale(), api.get<TaxSummary>(asked ? `${API.TAX}?year=${asked}` : API.TAX)]);
  const year = s.year;
  // this year, last year, and every saved year
  const years = [...new Set([thisYear, thisYear - 1, ...s.history.map((h) => h.year), year])].sort((a, b) => b - a);
  const yearHref = (y: number) => (y === thisYear ? PATHS.TAX : `${PATHS.TAX}?year=${y}`);
  const r = s.result;
  const fmt = new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 });
  const c = t.calc;
  const lines: [string, number, boolean?][] = [
    [c.income, r.income],
    [c.expenses[s.profile.kind], -r.expenses],
    [c.personal, -r.personal],
    ...(r.sso ? [[c.sso, -r.sso] as [string, number]] : []),
    ...(r.pvd ? [[c.pvd, -r.pvd] as [string, number]] : []),
    ...([
      [c.children, r.children], [c.parents, r.parents], [c.rmf, r.rmf], [c.thaiEsg, r.thaiEsg],
      [c.lifeInsurance, r.lifeInsurance], [c.healthInsurance, r.healthInsurance], [c.parentsHealthInsurance, r.parentsHealthInsurance],
      [c.pensionInsurance, r.pensionInsurance], [c.easyReceipt, r.easyReceipt],
      [c.mortgage, r.mortgage], [c.other, r.other], [c.donations, r.donations],
    ] as [string, number][]).filter(([, v]) => v > 0).map(([l, v]) => [l, -v] as [string, number]),
    [c.taxable, r.taxable, true],
  ];

  return (
    <>
      <PageHeader title={t.title(year)} subtitle={t.subtitle} />
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm" aria-label={t.years}>
        <span className="mr-1 text-ink-2">{t.years}</span>
        {years.map((y) => (
          <Link key={y} scroll={false} aria-current={y === year ? "page" : undefined} className={`chip ${y === year ? "bg-brand border-transparent" : ""}`} href={yearHref(y)}>
            {t.yearLabel(y)}{s.history.some((h) => h.year === y) ? " ✓" : ""}
          </Link>
        ))}
      </nav>
      {!s.saved ? <p className="mb-4 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink-2">{year === thisYear ? t.estimate : t.estimatePast(year)}</p> : null}

      <div className="mb-4 grid-fluid-4">
          <Stat highlight label={t.stats.tax} hint={t.stats.perMonth(fmt.format(r.monthly))}><DisplayMoney value={r.tax} digits={0} /></Stat>
          <Stat label={t.stats.effective} hint={t.stats.effectiveHint}><Pct value={r.effectiveRate} /></Stat>
          <Stat label={t.stats.marginal} hint={t.stats.marginalHint}><Pct value={r.marginalRate} digits={0} /></Stat>
          <Stat
            label={r.balance > 0 ? t.stats.due : r.balance < 0 ? t.stats.refund : t.stats.even}
            hint={r.withheld ? t.stats.withheldHint(fmt.format(r.withheld)) : undefined}
          >
            <span className={r.balance > 0 ? "text-neg" : r.balance < 0 ? "text-pos" : ""}><DisplayMoney value={Math.abs(r.balance)} digits={0} /></span>
          </Stat>
        </div>


      <div className="layout-split">
          <Section title={t.form.title}>
            <TaxForm key={`${year}:${JSON.stringify(s.profile)}`} year={year} profile={s.profile} incomeFromData={s.incomeFromData} fromData={s.fromData} />
            {s.saved ? (
              <form action={resetTax} className="mt-3 border-t border-line pt-3">
                <input type="hidden" name="year" value={year} />
                <button className="link-muted text-sm">{t.form.reset}</button>
              </form>
            ) : null}
          </Section>
  
          <Section title={c.title}>
            <dl className="space-y-1.5 text-sm">
              {lines.map(([label, v, strong]) => (
                <div key={label} className={`flex justify-between gap-3 ${strong ? "border-t border-line pt-1.5 font-semibold" : ""}`}>
                  <dt className={strong ? "" : "text-ink-2"}>{label}</dt>
                  <dd><DisplayMoney value={v} digits={0} /></dd>
                </div>
              ))}
            </dl>
  
            <h3 className="mt-4 mb-1.5 text-base font-semibold">{c.bands}</h3>
            <table className="w-full text-sm">
              <thead><tr><th className="th">{c.band}</th><th className="th text-right">{c.rate}</th><th className="th text-right">{c.tax}</th></tr></thead>
              <tbody>
                {r.bands.map((b) => (
                  <tr key={b.from} className="border-t border-line">
                    <td className="td text-ink-2">{b.to === null ? c.above(fmt.format(b.from)) : `${fmt.format(b.from)}–${fmt.format(b.to)}`}</td>
                    <td className="td-num">{b.rate ? <Pct value={b.rate} digits={0} /> : c.exempt}</td>
                    <td className="td-num"><DisplayMoney value={b.tax} digits={0} /></td>
                  </tr>
                ))}
                <tr className="tr-total">
                  <td className="td" colSpan={2}>{c.total}</td>
                  <td className="td-num"><DisplayMoney value={r.tax} digits={0} /></td>
                </tr>
              </tbody>
            </table>
            {r.minimumTax ? <p className="mt-2 text-xs text-warn">{c.minimum(fmt.format(r.minimumTax))}</p> : null}
            <p className="mt-3 hint">{c.interest}</p>
          </Section>
        </div>

      <Section title={t.history.title} className="mt-4">
        {s.history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="th">{t.history.year}</th><th className="th text-right">{t.history.income}</th><th className="th text-right">{t.history.taxable}</th>
                  <th className="th text-right">{t.history.tax}</th><th className="th text-right">{t.history.effective}</th>
                  <th className="th text-right">{t.history.withheld}</th><th className="th text-right">{t.history.balance}</th>
                </tr>
              </thead>
              <tbody>
                {s.history.map((h) => (
                  <tr key={h.year} className={`border-t border-line ${h.year === year ? "bg-surface-2 font-semibold" : ""}`}>
                    <td className="td"><Link scroll={false} className="link" href={yearHref(h.year)}>{t.yearLabel(h.year)}</Link></td>
                    <td className="td-num"><DisplayMoney value={h.income} digits={0} /></td>
                    <td className="td-num"><DisplayMoney value={h.taxable} digits={0} /></td>
                    <td className="td-num"><DisplayMoney value={h.tax} digits={0} /></td>
                    <td className="td-num"><Pct value={h.effectiveRate} /></td>
                    <td className="td-num"><DisplayMoney value={h.withheld} digits={0} /></td>
                    <td className={`td-num ${h.balance > 0 ? "text-neg" : h.balance < 0 ? "text-pos" : ""}`}><DisplayMoney value={Math.abs(h.balance)} digits={0} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="hint">{t.history.empty}</p>}
      </Section>
    </>
  );
}
