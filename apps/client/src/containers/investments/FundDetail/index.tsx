import Link from "next/link";
import { navLag, type SecFundDetail } from "@thasset/shared";
import { chartColor } from "@/components/charts";
import { Drawer } from "@/components/Drawer";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { fundDetailMessages } from "@/containers/investments/FundDetail/messages";
import { formatDate } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { ApiError, api } from "@/libs/api";

const pct = (v: number | null, signed = false) =>
  v === null ? "–" : `${signed && v > 0 ? "+" : ""}${(Math.round(v * 100) / 100 || 0).toFixed(2)}%`;
const tone = (v: number | null) => (v === null ? "text-ink-3" : v > 0 ? "text-pos" : v < 0 ? "text-neg" : "");

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Horizontal bars for asset allocation / top holdings (% of NAV). */
function Bars({ rows }: { rows: { name: string; percent: number }[] }) {
  const max = Math.max(100, ...rows.map((r) => r.percent));
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((r, i) => (
        <li key={`${r.name}-${i}`}>
          <div className="flex justify-between gap-3"><span className="min-w-0 truncate text-ink-2" title={r.name}>{r.name}</span><span className="num shrink-0">{pct(r.percent)}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-surface-2">
            <div className="h-1.5 rounded-full" style={{ width: `${Math.max(0, (r.percent / max) * 100)}%`, background: chartColor(i) }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Thai fund details from SEC Thailand, in a panel that slides in from the right. */
export async function FundDetail({ projId, cls, closeHref }: { projId: string; cls: string | null; closeHref: string }) {
  const [locale, t] = await Promise.all([getLocale(), getMessages(fundDetailMessages)]);
  let d: SecFundDetail | null = null;
  let error: string | null = null;
  try {
    d = await api.get<SecFundDetail>(API.HOLDINGS.SEC_FUND(projId, cls));
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    error = e.message;
  }
  const title = d ? `${d.abbr}${d.fundClass && d.fundClass.toLowerCase() !== "main" && d.fundClass !== d.abbr ? ` · ${d.fundClass}` : ""}` : projId;
  const f = d?.factsheet ?? null;
  const p = d?.profile ?? null;
  const lag = navLag(p);
  const info: [string, string | null][] = p ? [
    [t.info.navLag, lag ? `${lag} · ${t.navLag[lag]}` : null],
    [t.info.policy, p.policy],
    [t.info.style, p.managementStyle ? t.style[p.managementStyle as keyof typeof t.style] ?? p.managementStyle : null],
    [t.info.feeder, [p.feederMaster, p.feederCountry].filter(Boolean).join(" · ") || null],
    [t.info.fxHedging, p.fxHedging],
    [t.info.taxIncentive, p.taxIncentive],
    [t.info.retail, p.retailType ? t.retail[p.retailType] ?? p.retailType : null],
    [t.info.inception, p.initDate ? formatDate(locale, p.initDate, { day: "numeric", month: "short", year: "numeric" }) : null],
    [t.info.benchmark, f?.benchmarks.join(" · ") || null],
  ] : [];

  return (
    <Drawer title={title} closeHref={closeHref} closeLabel={t.close}
      subtitle={d ? <>{(locale === "th" ? d.nameTh : d.nameEn) ?? d.nameTh ?? d.nameEn}<span className="block hint">{d.company}</span></> : null}>
      {error || !d ? <p className="text-sm text-neg">{error ?? t.notFound}</p> : (
        <>
          {d.classes.length > 1 ? (
            <nav className="seg mb-4 flex-wrap" aria-label={t.classes}>
              {d.classes.map((c) => (
                <Link key={c} scroll={false} className="seg-item" aria-current={c === d!.fundClass ? "page" : undefined}
                  href={`${PATHS.INVESTMENTS}?${new URLSearchParams({ fund: d!.projId, cls: c })}`}>{c}</Link>
              ))}
            </nav>
          ) : null}

          {f?.risk ? (
            <Block title={t.risk}>
              <div className="flex gap-1" role="img" aria-label={`${t.risk} ${f.risk.code ?? ""}`}>
                {Array.from({ length: 8 }, (_, i) => (
                  <span key={i} className={`grid h-7 flex-1 place-items-center rounded-md text-xs ${i + 1 === f.risk!.level ? "font-semibold text-accent-ink" : "bg-surface-2 text-ink-3"}`}
                    style={i + 1 === f.risk!.level ? { background: i < 3 ? "var(--pos)" : i < 5 ? "var(--warn)" : "var(--neg)" } : undefined}>{i + 1}</span>
                ))}
              </div>
              {f.risk.description ? <p className="mt-2 hint">{f.risk.description}</p> : null}
            </Block>
          ) : null}

          {f?.returns.length ? (
            <Block title={t.returns}>
              <div className="table-scroll">
                <table className="w-full text-sm">
                  <thead><tr><th className="th">{t.period}</th><th className="th text-right">{t.fund}</th><th className="th text-right">{t.volatility}</th><th className="th text-right">{t.benchmarkVolatility}</th></tr></thead>
                  <tbody>
                    {f.returns.map((r) => (
                      <tr key={r.period} className="border-t border-line">
                        <td className="td">{t.periods[r.period as keyof typeof t.periods] ?? r.period}</td>
                        <td className={`td-num num font-medium ${tone(r.fund)}`}>{pct(r.fund, true)}</td>
                        <td className="td-num num text-ink-2">{pct(r.volatility)}</td>
                        <td className="td-num num text-ink-3">{pct(r.benchmarkVolatility)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 hint">{t.returnsNote}</p>
            </Block>
          ) : null}

          {f?.fees.length ? (
            <Block title={t.fees}>
              <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {f.fees.map((x) => (
                  <li key={x.name} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 text-ink-2">{x.name}</span>
                    <span className="shrink-0 text-right">
                      <span className="num font-medium">{pct(x.actual)}</span>
                      {x.max !== null && x.max !== x.actual ? <span className="block hint">{t.feeMax(pct(x.max))}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}

          <div className="grid gap-x-6 sm:grid-cols-2">
            {f?.allocation.length ? <Block title={t.allocation}><Bars rows={f.allocation} /></Block> : null}
            {f?.topHoldings.length ? <Block title={t.top}><Bars rows={f.topHoldings} /></Block> : null}
          </div>

          {d.dividends.length ? (
            <Block title={t.dividends}>
              <ul className="space-y-1 text-sm">
                {d.dividends.slice(0, 6).map((x) => (
                  <li key={`${x.fundClass}-${x.payDate}`} className="flex justify-between gap-3">
                    <span className="text-ink-2">{formatDate(locale, x.payDate, { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="num">{t.perUnit(x.perUnit.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""))}</span>
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}

          {info.some(([, v]) => v) ? (
            <Block title={t.about}>
              <dl className="divide-y divide-line rounded-xl border border-line text-sm">
                {info.filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="grid gap-1 px-3 py-2 sm:grid-cols-3">
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="whitespace-pre-line break-words sm:col-span-2">{v}</dd>
                  </div>
                ))}
              </dl>
            </Block>
          ) : null}

          {f?.urls.factsheet || f?.urls.prospectus ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {f.urls.factsheet ? <a className="btn-ghost" href={f.urls.factsheet} target="_blank" rel="noopener noreferrer">{t.factsheet}</a> : null}
              {f.urls.prospectus ? <a className="btn-ghost" href={/^https?:/i.test(f.urls.prospectus) ? f.urls.prospectus : `https://${f.urls.prospectus}`} target="_blank" rel="noopener noreferrer">{t.prospectus}</a> : null}
            </div>
          ) : null}

          {d.factsheetError ? <p className="mb-2 text-sm text-warn">{t.factsheetError(d.factsheetError)}</p> : null}
          <p className="hint">{t.source}{f?.asOf ? ` · ${t.asOf(formatDate(locale, f.asOf, { day: "numeric", month: "short", year: "numeric" }))}` : ""}</p>
        </>
      )}
    </Drawer>
  );
}
