import { noNegZero } from "@thasset/core";
import type { ExchangeRateBoard } from "@thasset/shared";
import { refreshExchangeRates } from "@/app/api/deposit-rates/actions/deposit-rate.action";
import { Empty, PageHeader, Section } from "@/components/ui";
import { API } from "@/constants/api";
import { FxConverter } from "@/containers/deposit-rates/FxConverter";
import { RatesTabs } from "@/containers/deposit-rates/RatesTabs";
import { RefreshBot } from "@/containers/deposit-rates/RefreshBot";
import { depositRatesMessages } from "@/containers/deposit-rates/messages";
import { formatDate, intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";

/** Bank of Thailand daily average exchange rates: converter + table. */
export async function ExchangeRatesContainer() {
  const [locale, m, board] = await Promise.all([getLocale(), getMessages(depositRatesMessages), api.get<ExchangeRateBoard>(API.RATES.FX)]);
  const t = m.fx;
  const f4 = new Intl.NumberFormat(intlTag(locale), { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const fmt = (v: number | null) => (v === null ? "–" : v < 0.1 ? v.toFixed(6) : f4.format(v));
  const withMid = board.rows.filter((r) => r.mid !== null).map((r) => ({ currency: r.currency, mid: r.mid! }));

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle}
        actions={<RefreshBot action={refreshExchangeRates} configured labels={{ refresh: t.refresh, pending: t.pending }} />} />
      <RatesTabs active="fx" labels={m.tabs} />
      {board.rows.length === 0 ? <Section title={t.title}><Empty>{t.empty}</Empty></Section> : (
        <>
          <Section title={t.convert} className="mb-4"><FxConverter rates={withMid} /></Section>
          <Section title={t.asOf(formatDate(locale, board.date, { day: "numeric", month: "long", year: "numeric" }))}
            actions={<span className="hint">{t.perUnit}</span>}>
            <div className="table-scroll">
              <table className="rtable w-full md:min-w-table-lg">
                <thead><tr>
                  <th className="th">{t.currency}</th>
                  <th className="th text-right">{t.buyingSight}</th>
                  <th className="th text-right">{t.buyingTransfer}</th>
                  <th className="th text-right">{t.selling}</th>
                  <th className="th text-right">{t.mid}</th>
                  <th className="th text-right">{t.change}</th>
                </tr></thead>
                <tbody>
                  {board.rows.map((r) => {
                    const ch = r.mid !== null && r.previousMid ? noNegZero(((r.mid - r.previousMid) / r.previousMid) * 100, 2) : null;
                    return (
                      <tr key={r.currency} className="border-t border-line">
                        <td className="td"><div className="font-medium">{r.currency}</div><div className="hint">{(locale === "th" ? r.nameTh : r.nameEn) ?? ""}</div></td>
                        <td data-label={t.buyingSight} className="td-num num">{fmt(r.buyingSight)}</td>
                        <td data-label={t.buyingTransfer} className="td-num num">{fmt(r.buyingTransfer)}</td>
                        <td data-label={t.selling} className="td-num num">{fmt(r.selling)}</td>
                        <td data-label={t.mid} className="td-num num font-medium">{fmt(r.mid)}</td>
                        <td data-label={t.change} className={`td-num num ${ch === null ? "text-ink-3" : ch > 0 ? "text-pos" : ch < 0 ? "text-neg" : ""}`}>
                          {ch === null ? "–" : `${ch > 0 ? "+" : ""}${ch.toFixed(2)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </>
  );
}
