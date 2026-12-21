"use client";

import { useMemo } from "react";
import { useForm } from "react-hook-form";
import type { AccountRow } from "@thasset/shared";
import { saveAccount } from "@/app/api/accounts/actions/account.action";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { accountsMessages } from "@/containers/accounts/messages";
import { useMessages } from "@/i18n/client";
import { Input, Select } from "@/components/Field";
import { MONEY_CURRENCIES } from "@/constants/currency";

/** The deposit products an account can follow (from the rates data). */
export type RateOption = {
  id: number; institutionId: number; product: string; productType: string; termMonths: number | null; rate: number; source: string;
};

/** Account type that follows from the chosen product. */
const ACCOUNT_TYPE: Record<string, string> = {
  savings: "savings", digital_savings: "savings", fixed: "fixed", special_fixed: "fixed", tax_free: "tax_free",
};
const GROUP_ORDER = ["savings", "digital_savings", "fixed", "special_fixed", "tax_free"];
/** Money with no bank: these need no product. */
const NO_BANK = ["cash", "ewallet", "brokerage", "other"];

const MANUAL = "manual";
const pctText = (r: number) => `${(r * 100).toFixed(3)}%`;

/** The usual product at a bank: its ordinary savings account (the lowest-rate savings product), else the first. */
function defaultRate(options: RateOption[]): RateOption | undefined {
  const savings = options.filter((o) => o.productType === "savings");
  const plain = savings.filter((o) => /^(เงินฝาก|บัญชี(เงินฝาก)?)?ออมทรัพย์|สะสมทรัพย์/.test(o.product.trim()));
  const lowest = (list: RateOption[]) => [...list].sort((a, b) => a.rate - b.rate)[0];
  return lowest(plain) ?? lowest(savings) ?? options[0];
}

/**
 * Pick a bank, then one of its deposit products: the account follows that product's rate and
 * takes its type (savings / fixed / tax-free). No bank: cash, e-wallet, brokerage or other.
 */
export function AccountForm({ institutions, rates, initial }: {
  institutions: { id: number; nameTh: string; kind: string }[];
  rates: RateOption[];
  initial?: AccountRow;
}) {
  const t = useMessages(accountsMessages).form;
  // with a bank: the linked product, a typed-in rate, or the usual product · without: the kind of money
  const initialChoice = initial
    ? initial.rateId ? String(initial.rateId)
      : !initial.institutionId ? initial.type
      : initial.interestRate ? MANUAL : "" // no rate yet: suggest the bank's usual product
    : "";
  const form = useForm<{ institutionId: string; choice: string }>({
    defaultValues: { institutionId: initial?.institutionId ? String(initial.institutionId) : "", choice: initialChoice },
  });
  const institutionId = form.watch("institutionId");
  const choice = form.watch("choice");

  const options = useMemo(() => {
    if (!institutionId) return [];
    return rates
      .filter((r) => r.institutionId === Number(institutionId) && ACCOUNT_TYPE[r.productType])
      .sort((a, b) => b.rate - a.rate);
  }, [rates, institutionId]);
  const groups = GROUP_ORDER.map((g) => [g, options.filter((o) => o.productType === g)] as const).filter(([, list]) => list.length);

  const auto = defaultRate(options);
  const selected = institutionId
    ? choice === MANUAL || options.some((o) => String(o.id) === choice) ? choice : auto ? String(auto.id) : MANUAL
    : NO_BANK.includes(choice) ? choice : "cash";
  const picked = options.find((o) => String(o.id) === selected);
  const type = picked ? ACCOUNT_TYPE[picked.productType]! : institutionId ? (initial?.institutionId && !NO_BANK.includes(initial.type) ? initial.type : "savings") : selected;
  const manualPct = initial?.interestRate && !initial.rateId ? (Number(initial.interestRate) * 100).toString() : "";
  const showRate = !picked && type !== "cash";

  const label = (o: RateOption) => `${o.product}${o.termMonths ? ` · ${t.months(o.termMonths)}` : ""} — ${pctText(o.rate)}`;

  return (
    <ActionForm form={form} action={saveAccount} resetOnSuccess={!initial} className="grid-fluid-4" data-testid="account-form">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <Field label={t.name}><Input className="input" name="name" defaultValue={initial?.name} placeholder={t.namePlaceholder} /></Field>
      <Field label={t.institution}>
        <Select className="input" name="institutionId" onChange={() => form.setValue("choice", "")}>
          <option value="">{t.unspecified}</option>
          {institutions.map((i) => <option key={i.id} value={i.id}>{i.nameTh}</option>)}
        </Select>
      </Field>
      <Field label={t.currency}>
        <Select className="input" name="currency" defaultValue={initial?.currency ?? "THB"}>
          {MONEY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        {initial ? <span className="mt-1 block hint">{t.currencyHint}</span> : null}
      </Field>
      <Field label={t.openingBalance}><Input className="input num" name="openingBalance" inputMode="decimal" defaultValue={initial ? Number(initial.openingBalance) : ""} placeholder="20000" required /></Field>
      <Field label={t.asOf}><Input className="input" type="date" name="openingDate" defaultValue={initial?.openingDate ?? new Date().toLocaleDateString("sv-SE")} /></Field>

      <Field label={t.product} className="sm:col-span-2">
        <Select className="input" value={selected} onChange={(e) => form.setValue("choice", e.target.value)}>
          {institutionId ? (
            <>
              {groups.map(([g, list]) => (
                <optgroup key={g} label={t.groups[g]}>
                  {list.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
                </optgroup>
              ))}
              <option value={MANUAL}>{t.manual}</option>
            </>
          ) : NO_BANK.map((k) => <option key={k} value={k}>{t.noBank[k]}</option>)}
        </Select>
        <span className="mt-1 block hint">{!institutionId ? t.pickBank : picked ? t.linkedHint : options.length === 0 ? t.noProducts : null}</span>
      </Field>
      <input type="hidden" name="type" value={type} />
      {picked ? <input type="hidden" name="rateId" value={picked.id} /> : null}
      {showRate ? (
        <Field label={t.rate}><Input className="input num" name="interestRate" inputMode="decimal" defaultValue={manualPct} placeholder="1.5" /></Field>
      ) : null}

      <Field label={t.note}><Input className="input" name="note" defaultValue={initial?.note ?? ""} placeholder={t.notePlaceholder} /></Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <div className="ml-auto"><SubmitButton>{initial ? t.saveEdit : t.add}</SubmitButton></div>
      </div>
    </ActionForm>
  );
}
