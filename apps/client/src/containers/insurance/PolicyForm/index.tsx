"use client";

import { useForm } from "react-hook-form";
import { defaultTaxType, INSURANCE_KINDS, INSURANCE_TAX_TYPES, PREMIUM_FREQUENCIES, type InsuranceKind } from "@thasset/core";
import type { InsuranceRow } from "@thasset/shared";
import { savePolicy } from "@/app/api/insurance/actions/insurance.action";
import { ActionForm } from "@/components/ActionForm";
import { Input, Select } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { useMessages } from "@/i18n/client";
import { insuranceMessages } from "../messages";

type Fields = { kind: InsuranceKind; taxType: string };

/** Picking a type also picks its usual tax deduction (changeable). */
export function PolicyForm({ editing }: { editing?: InsuranceRow }) {
  const t = useMessages(insuranceMessages);
  const f = t.form;
  const kind0 = editing?.kind ?? "health";
  const form = useForm<Fields>({ defaultValues: { kind: kind0, taxType: editing?.taxType ?? defaultTaxType(kind0) } });

  return (
    <ActionForm form={form} action={savePolicy} resetOnSuccess={!editing} defaultValues={{ kind: kind0, taxType: defaultTaxType(kind0) }}
      className="grid-fluid-4" data-testid="policy-form">
      {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
      <Field label={f.name}><Input className="input" name="name" defaultValue={editing?.name} placeholder={f.namePlaceholder} required /></Field>
      <Field label={f.insurer}><Input className="input" name="insurer" defaultValue={editing?.insurer ?? ""} placeholder={f.insurerPlaceholder} /></Field>
      <Field label={f.kind}>
        <Select className="input" name="kind" onChange={(e) => form.setValue("taxType", defaultTaxType(e.target.value as InsuranceKind))}>
          {INSURANCE_KINDS.map((k) => <option key={k} value={k}>{t.kind[k]}</option>)}
        </Select>
      </Field>
      <Field label={f.sumInsured}><Input className="input num" name="sumInsured" inputMode="decimal" defaultValue={editing?.sumInsured ? Number(editing.sumInsured) : ""} placeholder="1000000" /></Field>
      <Field label={f.premium}><Input className="input num" name="premium" inputMode="decimal" defaultValue={editing ? Number(editing.premium) : ""} placeholder="20000" required /></Field>
      <Field label={f.frequency}>
        <Select className="input" name="frequency" defaultValue={editing?.frequency ?? "annual"}>
          {PREMIUM_FREQUENCIES.map((k) => <option key={k} value={k}>{t.frequency[k]}</option>)}
        </Select>
      </Field>
      <Field label={f.startDate}><Input className="input" type="date" name="startDate" defaultValue={editing?.startDate ?? ""} required /></Field>
      <Field label={f.payYears}>
        <Input className="input num" name="payYears" type="number" min={1} max={99} step={1} defaultValue={editing?.payYears ?? ""} placeholder="10" />
        <span className="mt-1 block hint">{f.payYearsHint}</span>
      </Field>
      <Field label={f.endDate}>
        <Input className="input" type="date" name="endDate" defaultValue={editing?.endDate ?? ""} />
        <span className="mt-1 block hint">{f.endDateHint}</span>
      </Field>
      <Field label={f.taxType} className="sm:col-span-2">
        <Select className="input" name="taxType">
          {INSURANCE_TAX_TYPES.map((k) => <option key={k} value={k}>{t.taxType[k]}</option>)}
        </Select>
        <span className="mt-1 block hint">{f.taxTypeHint}</span>
      </Field>
      <Field label={f.note}><Input className="input" name="note" defaultValue={editing?.note ?? ""} placeholder={f.notePlaceholder} /></Field>
      <div className="form-actions"><SubmitButton>{editing ? f.saveEdit : f.add}</SubmitButton></div>
    </ActionForm>
  );
}
