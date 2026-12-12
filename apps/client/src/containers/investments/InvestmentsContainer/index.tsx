import { Modal } from "@/components/Modal";
import Link from "next/link";
import { activeDca, shortHoldingName } from "@thasset/core";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import type { AccountRow, DataSource, HoldingRow } from "@thasset/shared";
import { deleteHolding, refreshAll, refreshOne, setManualPrice } from "@/app/api/investments/actions/holding.action";
import { API } from "@/constants/api";
import { LABELS } from "@/constants/labels";
import { PATHS } from "@/constants/path";
import { FundDetail } from "@/containers/investments/FundDetail";
import { HoldingForm } from "@/containers/investments/HoldingForm";
import { RefreshAll } from "@/containers/investments/RefreshAll";
import { investmentsMessages } from "@/containers/investments/messages";
import { common, formatDate, intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { Input } from "@/components/Field";
import { QuickForm } from "@/components/ActionForm";

export async function InvestmentsContainer({ sp }: { sp: { edit?: string; fund?: string; cls?: string } }) {
  const locale = await getLocale();
  const [t, c, { asset: ASSET_LABEL }] = await Promise.all([getMessages(investmentsMessages), getMessages(common), getMessages(LABELS)]);
  const [rows, sources, accountRows] = await Promise.all([
    api.get<HoldingRow[]>(API.HOLDINGS.LIST(true)), api.get<DataSource[]>(API.SETTINGS.SOURCES), api.get<AccountRow[]>(API.ACCOUNTS.LIST()),
  ]);
  const active = rows.filter((r) => !r.archived);
  const editing = sp.edit ? rows.find((r) => r.id === Number(sp.edit)) : undefined;
  // cost and gain only over holdings that have a value, so the two stay comparable
  const priced = active.filter((r) => r.value !== null);
  const value = priced.reduce((s, r) => s + r.value!, 0);
  const cost = priced.reduce((s, r) => s + r.cost, 0);
  const today = new Date().toLocaleDateString("sv-SE");
  const dca = active.reduce((s, r) => s + activeDca(r, today), 0);
  const missingFx = active.filter((r) => r.value === null);
  const dividends = active.reduce((s, r) => s + (r.dividend12m?.amount ?? 0), 0);
  const byType = new Map<string, number>();
  for (const r of active) byType.set(r.assetType, (byType.get(r.assetType) ?? 0) + (r.value ?? 0));

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        <HoldingForm key={editing?.id ?? "new"}
          hasSheet={sources.some((s) => s.key === "sheet" && s.ok)}
          accounts={accountRows.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))}
          initial={editing ? {
            id: editing.id, name: editing.name, assetType: editing.assetType, priceSource: editing.priceSource, googleTicker: editing.googleTicker,
            secProjId: editing.secProjId, secFundClass: editing.secFundClass, units: editing.units, cost: editing.cost, costLocal: editing.costLocalGiven ? editing.costLocal : null, currency: editing.currency,
            manualPrice: editing.manualPrice, note: editing.note,
            dcaAmount: editing.dcaAmount, dcaFrequency: editing.dcaFrequency, dcaDay: editing.dcaDay,
            dcaAccountId: editing.dcaAccountId, dcaEndDate: editing.dcaEndDate,
          } : undefined} />
    </>
  );
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} actions={<RefreshAll action={refreshAll} />} />
      <div className="mb-4 grid-fluid-4">
        <Stat highlight label={t.stats.value}><DisplayMoney value={value} /></Stat>
        <Stat label={t.stats.cost}><DisplayMoney value={cost} /></Stat>
        <Stat label={t.stats.gain} hint={cost > 0 ? <Pct value={(value - cost) / cost} signed /> : undefined}><DisplayMoney value={value - cost} signed /></Stat>
        <Stat label={t.stats.dca} hint={dividends > 0 ? <>{t.stats.dividends} <DisplayMoney value={dividends} digits={0} /></> : undefined}><DisplayMoney value={dca} digits={0} /></Stat>
      </div>
      {missingFx.length ? <p className="mb-4 text-sm text-warn">{t.missingFx(missingFx.map((r) => r.currency).filter((v, i, a) => a.indexOf(v) === i).join(", "))}</p> : null}


      <Section title={t.form.addTitle} className="mb-4">
        {form(undefined)}
      </Section>
      {editing ? (
        <Modal title={t.form.editTitle(shortHoldingName(editing.name))} closeHref={PATHS.INVESTMENTS} closeLabel={c.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      <Section title={t.table.title}>
        {rows.length === 0 ? <Empty>{t.table.empty}</Empty> : (
          <div className="table-scroll">
            <table className="rtable w-full md:min-w-table-2xl">
              <thead><tr>
                <th className="th">{t.table.name}</th><th className="th text-right">{t.table.units}</th><th className="th text-right">{t.table.price}</th>
                <th className="th text-right">{t.table.value}</th><th className="th text-right">{t.table.cost}</th><th className="th text-right">{t.table.gain}</th><th className="th text-right">{t.table.weight}</th><th className="th" />
              </tr></thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.id} className={`border-t border-line align-top ${h.archived ? "opacity-50" : ""}`}>
                    <td className="td">
                      <div className="font-medium" title={shortHoldingName(h.name) !== h.name ? h.name : undefined}>
                        {h.priceSource === "sec" && h.secProjId ? (
                          <Link scroll={false} className="hover:underline" title={t.table.fundDetail}
                            href={`${PATHS.INVESTMENTS}?${new URLSearchParams({ fund: h.secProjId, ...(h.secFundClass ? { cls: h.secFundClass } : {}) })}`}>{shortHoldingName(h.name)} <span aria-hidden className="text-ink-3">›</span></Link>
                        ) : shortHoldingName(h.name)}
                      </div>
                      <div className="hint">{ASSET_LABEL[h.assetType]} · <span className="chip">{t.source[h.priceSource]}</span> {h.googleTicker ?? h.secProjId ?? ""}</div>
                    </td>
                    <td data-label={t.table.units} className="td num text-right">{h.units.toLocaleString(intlTag(locale), { maximumFractionDigits: 4 })}</td>
                    <td data-label={t.table.price} className="td-num">
                      <div className="num">{h.price ? h.price.toLocaleString(intlTag(locale), { maximumFractionDigits: 4 }) : "–"} <span className="hint">{h.currency}</span></div>
                      {h.currency !== "THB" ? (
                        <div className="num text-sm">{h.priceThb != null ? `≈ ${h.priceThb.toLocaleString(intlTag(locale), { maximumFractionDigits: 2 })}` : "–"} <span className="hint">THB</span></div>
                      ) : null}
                      <div className="hint">{h.priceDate ? formatDate(locale, h.priceDate) : h.priceSource === "manual" ? t.table.manual : t.table.noPrice}{h.navLag ? <> · <span className="chip" title={t.table.navLag[h.navLag]}>{h.navLag}</span></> : null}</div>
                      {h.currency !== "THB" && h.fxRate != null ? (
                        <div className="hint">{t.table.fx(h.currency, h.fxRate.toLocaleString(intlTag(locale), { maximumFractionDigits: 4 }), t.table.fxSource[(h.fxSource ?? "google") as "bot"], h.fxDate ? formatDate(locale, h.fxDate, { day: "numeric", month: "short" }) : "")}</div>
                      ) : null}
                    </td>
                    <td data-label={t.table.value} className="td-num font-medium">
                      <DisplayMoney value={h.value} />
                      {h.dividend12m ? (
                        <div className="hint font-normal" title={t.table.dividendTitle(h.dividend12m.times, formatDate(locale, h.dividend12m.lastDate))}>
                          {t.table.dividend} <DisplayMoney value={h.dividend12m.amount} digits={0} />{h.dividend12m.yield !== null ? <> · <Pct value={h.dividend12m.yield} /></> : null}
                        </div>
                      ) : null}
                    </td>
                    <td data-label={t.table.cost} className="td-num text-ink-2">
                      <DisplayMoney value={h.cost} />
                      {h.currency !== "THB" && h.costLocal != null ? <div className="hint">{h.costLocal.toLocaleString(intlTag(locale), { maximumFractionDigits: 2 })} {h.currency}{h.costLocalGiven ? "" : " ≈"}</div> : null}
                    </td>
                    <td data-label={t.table.gain} className="td-num">
                      <DisplayMoney value={h.gain} signed /><div className="text-xs"><Pct value={h.gainPct} signed /></div>
                      {h.currency !== "THB" && h.gainLocalPct != null ? (
                        <div className="hint">{t.table.priceMove} <Pct value={h.gainLocalPct} signed />{h.fxGain != null && h.costLocalGiven ? <> · {t.table.fxMove} <DisplayMoney value={h.fxGain} signed digits={0} /></> : null}</div>
                      ) : null}
                    </td>
                    <td data-label={t.table.weight} className="td-num text-ink-2"><Pct value={value ? (h.value ?? 0) / value : 0} digits={1} /></td>
                    <td className="td-num">
                      {h.priceSource === "manual" ? (
                        <QuickForm action={setManualPrice} className="mb-1 inline-flex gap-1"><input type="hidden" name="id" value={h.id} /><Input className="input h-7 w-24 py-0.5 text-xs" name="price" placeholder={t.table.newNav} inputMode="decimal" required pattern="[0-9]+(\.[0-9]+)?" /><button className="btn-sm">{t.table.update}</button></QuickForm>
                      ) : (
                        <form action={refreshOne} className="inline"><input type="hidden" name="id" value={h.id} /><button className="btn-sm">{t.table.fetchPrice}</button></form>
                      )}{" "}
                      <Link href={`${PATHS.INVESTMENTS}?edit=${h.id}`} className="btn-sm">{c.edit}</Link>{" "}
                      <DeleteButton action={deleteHolding} id={h.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {byType.size > 1 ? (
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-ink-2">
            {[...byType.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => <span key={k}>{ASSET_LABEL[k]} <span className="num text-ink">{value ? ((v / value) * 100).toFixed(1) : 0}%</span></span>)}
          </div>
        ) : null}
        <p className="mt-3 hint">{t.table.googleNote}</p>
      </Section>
      {sp.fund ? <FundDetail projId={sp.fund} cls={sp.cls ?? null} closeHref={PATHS.INVESTMENTS} /> : null}
    </>
  );
}
