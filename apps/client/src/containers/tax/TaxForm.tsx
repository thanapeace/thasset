"use client";

import { useForm } from "react-hook-form";
import { typicalSso } from "@thasset/core";
import type { IncomeKind, SsoScheme, TaxDataDeductions, TaxProfile } from "@thasset/shared";
import { saveTax } from "@/app/api/tax/actions/tax.action";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { intlTag } from "@/i18n";
import { useLocale, useMessages } from "@/i18n/client";
import { taxMessages } from "./messages";
import { Input, Select } from "@/components/Field";

/** Income type decides what applies: provident fund for salaried people, the usual social security scheme. */
export function TaxForm({ year, profile, incomeFromData, fromData }: { year: number; profile: TaxProfile; incomeFromData: number; fromData: TaxDataDeductions }) {
  const t = useMessages(taxMessages).form;
  const fmt = new Intl.NumberFormat(intlTag(useLocale()), { maximumFractionDigits: 0 });
  const form = useForm<{ kind: IncomeKind; sso: SsoScheme; annualIncome: string }>({
    defaultValues: { kind: profile.kind, sso: profile.sso, annualIncome: String(profile.annualIncome || "") },
  });
  const [kind, sso, income] = form.watch(["kind", "sso", "annualIncome"]);
  const typical = typicalSso({ kind, sso, annualIncome: Number(income) || 0 }, year);

  /** An amount the app can fill from the user's data: blank = use it (shown as the placeholder). */
  const dataField = (name: keyof TaxDataDeductions, label: string, hint: string) => {
    const found = fromData[name];
    const own = profile[name];
    return (
      <Field label={label}>
        <Input className="input num" name={name} inputMode="decimal" defaultValue={own ?? ""} placeholder="10000" />
        <span className="mt-1 block hint">{hint}</span>
        <span className="mt-0.5 block hint">{found ? t.fromData(fmt.format(found), t.where[name]) : t.noData(t.where[name])}</span>
      </Field>
    );
  };

  /** the usual social security scheme for that kind of income */
  function pickKind(next: IncomeKind) {
    if (next === "salary" && sso !== "s33") form.setValue("sso", "s33");
    if (next !== "salary" && sso === "s33") form.setValue("sso", "s40");
  }

  return (
    <ActionForm form={form} action={saveTax} resetOnSuccess={false} className="grid-fluid-2">
      <input type="hidden" name="year" value={year} />
      <Field label={t.kind} className="col-span-full">
        <Select className="input" name="kind" onChange={(e) => pickKind(e.target.value as IncomeKind)}>
          {(Object.keys(t.kinds) as IncomeKind[]).map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}
        </Select>
      </Field>
      <Field label={t.income} className="col-span-full">
        <Input className="input num" name="annualIncome" inputMode="decimal" placeholder="500000" required />
        {incomeFromData > 0 ? (
          <span className="mt-1 flex flex-wrap items-center gap-2 hint">
            {t.incomeHint(fmt.format(incomeFromData))}
            <button type="button" className="btn-sm" onClick={() => form.setValue("annualIncome", String(incomeFromData), { shouldValidate: true, shouldDirty: true })}>{t.useData}</button>
          </span>
        ) : null}
      </Field>
      {kind === "salary" ? (
        <Field label={t.pvd}>
          <Input className="input num" name="pvdPercent" inputMode="decimal" defaultValue={profile.pvdPercent || ""} placeholder="5" />
          <span className="mt-1 block hint">{t.pvdHint}</span>
        </Field>
      ) : null}
      <Field label={t.sso}>
        <Select className="input" name="sso">
          {(Object.keys(t.ssoSchemes) as SsoScheme[]).map((k) => <option key={k} value={k}>{t.ssoSchemes[k]}</option>)}
        </Select>
      </Field>
      {sso !== "none" ? (
        <Field label={t.ssoAmount}>
          <Input className="input num" name="ssoAmount" inputMode="decimal" defaultValue={profile.ssoAmount ?? ""} placeholder="10000" />
          <span className="mt-1 block hint">{t.ssoTypical(fmt.format(typical))}</span>
        </Field>
      ) : null}
      <h3 className="col-span-full mt-2 border-t border-line pt-3 text-base font-semibold">{t.family}</h3>
      <Field label={t.children}>
        <Input className="input num" name="children" type="number" min={0} max={20} step={1} defaultValue={profile.children || ""} placeholder="1" />
        <span className="mt-1 block hint">{t.childrenHint}</span>
      </Field>
      <Field label={t.childrenBonus}>
        <Input className="input num" name="childrenBonus" type="number" min={0} max={20} step={1} defaultValue={profile.childrenBonus || ""} placeholder="1" />
        <span className="mt-1 block hint">{t.childrenBonusHint}</span>
      </Field>
      <Field label={t.parents}>
        <Input className="input num" name="parents" type="number" min={0} max={4} step={1} defaultValue={profile.parents || ""} placeholder="2" />
        <span className="mt-1 block hint">{t.parentsHint}</span>
      </Field>

      <h3 className="col-span-full mt-2 border-t border-line pt-3 text-base font-semibold">{t.investAndHome}</h3>
      {dataField("rmf", t.rmf, t.rmfHint)}
      {dataField("thaiEsg", t.thaiEsg, t.thaiEsgHint)}
      {dataField("mortgageInterest", t.mortgage, t.mortgageHint)}
      {dataField("donations", t.donations, t.donationsHint)}
      <Field label={t.donationsDouble}>
        <Input className="input num" name="donationsDouble" inputMode="decimal" defaultValue={profile.donationsDouble || ""} placeholder="10000" />
      </Field>

      <h3 className="col-span-full mt-2 border-t border-line pt-3 text-base font-semibold">{t.insurance}</h3>
      {dataField("lifeInsurance", t.lifeInsurance, t.lifeInsuranceHint)}
      {dataField("healthInsurance", t.healthInsurance, t.healthInsuranceHint)}
      {dataField("parentsHealthInsurance", t.parentsHealthInsurance, t.parentsHealthInsuranceHint)}
      {dataField("pensionInsurance", t.pensionInsurance, t.pensionInsuranceHint)}

      <h3 className="col-span-full mt-2 border-t border-line pt-3 text-base font-semibold">{t.shopping}</h3>
      <Field label={t.easyReceipt}>
        <Input className="input num" name="easyReceipt" inputMode="decimal" defaultValue={profile.easyReceipt || ""} placeholder="30000" />
        <span className="mt-1 block hint">{t.easyReceiptHint}</span>
      </Field>
      <Field label={t.easyReceiptCommunity}>
        <Input className="input num" name="easyReceiptCommunity" inputMode="decimal" defaultValue={profile.easyReceiptCommunity || ""} placeholder="20000" />
        <span className="mt-1 block hint">{t.easyReceiptCommunityHint}</span>
      </Field>

      <h3 className="col-span-full mt-2 border-t border-line pt-3 text-base font-semibold">{t.otherSection}</h3>
      <Field label={t.other}>
        <Input className="input num" name="otherDeductions" inputMode="decimal" defaultValue={profile.otherDeductions || ""} placeholder="10000" />
        <span className="mt-1 block hint">{t.otherHint}</span>
      </Field>
      <Field label={t.withheld}>
        <Input className="input num" name="withheld" inputMode="decimal" defaultValue={profile.withheld || ""} placeholder="20000" />
      </Field>
      <p className="col-span-full hint">{t.check}</p>
      <div className="form-actions"><SubmitButton>{t.save}</SubmitButton></div>
    </ActionForm>
  );
}
