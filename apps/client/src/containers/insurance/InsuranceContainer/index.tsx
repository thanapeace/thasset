import { Modal } from "@/components/Modal";
import Link from "next/link";
import type { InsuranceRow } from "@thasset/shared";
import { deletePolicy } from "@/app/api/insurance/actions/insurance.action";
import { DeleteButton } from "@/components/DeleteButton";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { common, formatDate, intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { insuranceMessages } from "../messages";
import { PolicyForm } from "../PolicyForm";

/** Policies whose sum insured is paid on death. */
const LIFE_COVER = new Set(["life", "savings", "pension"]);

export async function InsuranceContainer({ sp }: { sp: { edit?: string } }) {
  const [locale, t, c0, list] = await Promise.all([
    getLocale(), getMessages(insuranceMessages), getMessages(common), api.get<InsuranceRow[]>(API.INSURANCE.ROOT),
  ]);
  const year = new Date().getFullYear();
  const fmt = new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 });
  const editing = sp.edit ? list.find((p) => p.id === Number(sp.edit)) : undefined;
  const active = list.filter((p) => p.status.active);
  const yearly = active.reduce((s, p) => s + p.status.yearly, 0);
  const next = active.filter((p) => p.status.nextPremium).sort((a, b) => a.status.nextPremium!.localeCompare(b.status.nextPremium!))[0];
  const cover = active.filter((p) => LIFE_COVER.has(p.kind)).reduce((s, p) => s + Number(p.sumInsured ?? 0), 0);
  const deductible = list.filter((p) => p.taxType !== "none").reduce((s, p) => s + p.status.paidThisYear, 0);

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        <PolicyForm key={editing?.id ?? "new"} editing={editing} />
    </>
  );
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="mb-4 grid-fluid-4">
        <Stat highlight label={t.stats.yearly} hint={t.stats.perMonth(fmt.format(yearly / 12))}><DisplayMoney value={yearly} digits={0} /></Stat>
        <Stat label={t.stats.next} hint={next ? `${next.name} · ${formatDate(locale, next.status.nextPremium!)}` : undefined}>
          {next ? <DisplayMoney value={Number(next.premium)} digits={0} /> : t.stats.none}
        </Stat>
        <Stat label={t.stats.cover} hint={t.stats.coverHint}><DisplayMoney value={cover} digits={0} /></Stat>
        <Stat label={t.stats.tax(year)} hint={<Link href={PATHS.TAX} className="link">{t.stats.taxHint}</Link>}><DisplayMoney value={deductible} digits={0} /></Stat>
      </div>

      <Section title={t.add} className="mb-4">
        {form(undefined)}
      </Section>
      {editing ? (
        <Modal title={t.editing(editing.name)} closeHref={PATHS.INSURANCE} closeLabel={c0.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      <Section title={t.list.title}>
        {list.length === 0 ? <Empty>{t.list.empty}</Empty> : (
          <div className="table-scroll">
            <table className="rtable w-full md:min-w-table-xl">
              <thead><tr>
                <th className="th">{t.list.policy}</th><th className="th text-right">{t.list.premium}</th><th className="th text-right">{t.list.yearly}</th>
                <th className="th text-right">{t.list.sumInsured}</th><th className="th">{t.list.next}</th><th className="th">{t.list.cover}</th><th className="th">{t.list.tax}</th><th className="th" />
              </tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} className={`border-t border-line ${p.status.active ? "" : "text-ink-3"}`}>
                    <td className="td"><div className="font-medium">{p.name}</div><div className="hint">{t.kind[p.kind]}{p.insurer ? ` · ${p.insurer}` : ""}</div></td>
                    <td data-label={t.list.premium} className="td-num"><DisplayMoney value={Number(p.premium)} digits={0} /><span className="hint"> {t.list.per(t.frequency[p.frequency]!)}</span></td>
                    <td data-label={t.list.yearly} className="td-num"><DisplayMoney value={p.status.yearly} digits={0} /></td>
                    <td data-label={t.list.sumInsured} className="td-num">{p.sumInsured ? <DisplayMoney value={Number(p.sumInsured)} digits={0} /> : "–"}</td>
                    <td data-label={t.list.next} className="td">{p.status.nextPremium ? formatDate(locale, p.status.nextPremium) : p.status.active ? t.list.paidUp : "–"}</td>
                    <td data-label={t.list.cover} className="td">{!p.status.active ? t.list.ended : p.endDate ? formatDate(locale, p.endDate) : t.list.noEnd}</td>
                    <td data-label={t.list.tax} className="td text-xs">{p.taxType === "none" ? "–" : t.taxType[p.taxType]!.replace(/\s*\(.*\)$/, "")}</td>
                    <td className="td-num">
                      <Link href={`${PATHS.INSURANCE}?edit=${p.id}`} className="btn-sm">{c0.edit}</Link>{" "}
                      <DeleteButton action={deletePolicy} id={p.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
