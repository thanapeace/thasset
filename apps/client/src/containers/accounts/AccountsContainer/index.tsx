import { deleteAccount } from "@/app/api/accounts/actions/account.action";
import { DeleteButton } from "@/components/DeleteButton";
import { Modal } from "@/components/Modal";
import Link from "next/link";
import { DisplayMoney } from "@/components/DisplayMoney";
import { Pct } from "@/components/Money";
import { BankDot, Empty, PageHeader, Section, Stat } from "@/components/ui";
import type { AccountRow, Institution, RateRow } from "@thasset/shared";
import { API } from "@/constants/api";
import { LABELS } from "@/constants/labels";
import { PATHS } from "@/constants/path";
import { AccountDetail } from "@/containers/accounts/AccountDetail";
import { AccountForm, type RateOption } from "@/containers/accounts/AccountForm";
import { accountsMessages } from "@/containers/accounts/messages";
import { common } from "@/i18n";
import { getMessages } from "@/i18n/server";
import { api } from "@/libs/api";

export async function AccountsContainer({ sp }: { sp: { edit?: string; archived?: string; detail?: string; dm?: string } }) {
  const [t, c, labels] = await Promise.all([getMessages(accountsMessages), getMessages(common), getMessages(LABELS)]);
  const showArchived = sp.archived === "1";
  const [rows, inst, rateRows] = await Promise.all([
    api.get<AccountRow[]>(API.ACCOUNTS.LIST(true)), api.get<Institution[]>(API.INSTITUTIONS.ROOT), api.get<RateRow[]>(API.RATES.LIST()),
  ]);
  const rates: RateOption[] = rateRows.map((r) => ({
    id: r.id, institutionId: r.institutionId, product: r.product, productType: r.productType,
    termMonths: r.termMonths, rate: Number(r.rate), source: r.source,
  }));
  const visible = rows.filter((r) => showArchived || !r.archived);
  const active = rows.filter((r) => !r.archived);
  const editing = sp.edit ? rows.find((r) => r.id === Number(sp.edit)) : undefined;
  const total = active.reduce((s, r) => s + r.balance, 0);
  const detail = sp.detail ? rows.find((r) => r.id === Number(sp.detail)) : undefined;
  const thisMonth = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.dm ?? "") && sp.dm! <= thisMonth ? sp.dm! : thisMonth;
  /** this page's URL with `patch` merged in (undefined drops a param) */
  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ archived: sp.archived, detail: sp.detail, dm: sp.dm, ...patch })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${PATHS.ACCOUNTS}?${s}` : PATHS.ACCOUNTS;
  };
  const interest = active.reduce((s, r) => s + r.yearlyInterest, 0);
  const byBank = new Map<string, { color: string; total: number }>();
  for (const r of active) {
    const k = r.institution?.nameTh ?? t.byBank.unspecified;
    const v = byBank.get(k) ?? { color: r.institution?.color ?? "var(--ink-3)", total: 0 };
    v.total += r.balance;
    byBank.set(k, v);
  }

  type Editing = typeof editing;
  /** the add form (no row) or, in the edit modal, the form for that row */
  const form = (editing: Editing) => (
    <>
        <AccountForm key={editing?.id ?? "new"} institutions={inst} rates={rates} initial={editing} />
    </>
  );
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="mb-4 grid-fluid-3">
        <Stat highlight label={t.stats.total}><DisplayMoney value={total} /></Stat>
        <Stat label={t.stats.interest} hint={t.stats.interestHint}><DisplayMoney value={interest} /></Stat>
        <Stat label={t.stats.count}>{active.length}</Stat>
      </div>

      <Section title={t.add} className="mb-4">
        {form(undefined)}
      </Section>
      {editing ? (
        <Modal title={t.editing(editing.name)} closeHref={href({})} closeLabel={c.cancel} wide>
          {form(editing)}
        </Modal>
      ) : null}

      <Section title={t.list.title} actions={
        <Link href={showArchived ? PATHS.ACCOUNTS : `${PATHS.ACCOUNTS}?archived=1`} className="link-muted">
          {showArchived ? t.list.hideArchived : t.list.showArchived}
        </Link>
      }>
        {visible.length === 0 ? <Empty>{t.list.empty}</Empty> : (
          <div className="table-scroll">
            <table className="w-full">
              <thead><tr>
                <th className="th">{t.list.account}</th><th className="th hidden sm:table-cell">{t.list.type}</th><th className="th text-right">{t.list.balance}</th>
                <th className="th"><span className="sr-only">{c.edit} / {c.delete}</span></th>
              </tr></thead>
              <tbody>
                {visible.map((a) => (
                  // the whole row opens the account's panel (the link's ::after covers the row)
                  <tr key={a.id} className={`relative cursor-pointer ${a.archived ? "opacity-50" : ""} ${detail?.id === a.id ? "bg-surface-2" : ""}`}>
                    <td className="td">
                      <Link scroll={false} href={href({ detail: String(a.id), dm: undefined })} aria-label={t.list.open(a.name)}
                        className="font-medium after:absolute after:inset-0 after:content-['']">{a.name}</Link>
                      <div className="hint"><BankDot color={a.institution?.color} name={a.institution?.nameTh ?? t.byBank.unspecified} /><span className="sm:hidden"> · {labels.accountType[a.type]}</span></div>
                    </td>
                    <td className="td hidden text-ink-2 sm:table-cell">{labels.accountType[a.type]}</td>
                    <td className="td-num font-medium">
                      {a.currency === "THB" ? <DisplayMoney value={a.balance} /> : (
                        <>
                          <DisplayMoney value={a.balanceLocal} currency={a.currency} />
                          {/* its value in the summary currency, at the latest BOT rate */}
                          <span className="block text-xs font-normal">{a.fxRate === null ? <span className="hint">{t.list.noRate}</span> : <DisplayMoney value={a.balance} />}</span>
                        </>
                      )}
                    </td>
                    {/* above the row's link, so these buttons get their own clicks */}
                    <td className="td w-px">
                      <div className="relative z-10 flex flex-col items-end gap-1 whitespace-nowrap sm:flex-row sm:items-center sm:justify-end sm:gap-1.5">
                        <Link scroll={false} href={href({ edit: String(a.id), detail: undefined, dm: undefined })} className="btn-sm">{c.edit}</Link>
                        <DeleteButton action={deleteAccount} id={a.id} confirmText={t.list.confirmDelete(a.name)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {byBank.size > 1 ? (
        <Section title={t.byBank.title} className="mt-6">
          <ul className="space-y-2">
            {[...byBank.entries()].sort((a, b) => b[1].total - a[1].total).map(([name, v]) => (
              <li key={name} className="flex items-center justify-between text-sm">
                <BankDot color={v.color} name={name} />
                <span className="flex items-center gap-3">
                  <span className="hidden hint sm:inline"><Pct value={total ? v.total / total : 0} digits={0} /></span>
                  <DisplayMoney value={v.total} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 hint">{t.byBank.note}</p>
        </Section>
      ) : null}

      {detail ? <AccountDetail key={`${detail.id}:${month}`} account={detail} accounts={rows} month={month} href={href} /> : null}
    </>
  );
}
