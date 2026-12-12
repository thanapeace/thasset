"use client";

import { FormProvider, useForm } from "react-hook-form";
import { formatBaht } from "@thasset/core";
import { Field } from "@/components/ui";
import { Input, Select } from "@/components/Field";
import { useMessages } from "@/i18n/client";
import { depositRatesMessages } from "../messages";

/** Amount in a foreign currency → baht at the BOT mid rate. */
export function FxConverter({ rates }: { rates: { currency: string; mid: number }[] }) {
  const t = useMessages(depositRatesMessages).fx;
  const form = useForm({ defaultValues: { amount: "", currency: rates[0]?.currency ?? "USD" } });
  const [amount, currency] = form.watch(["amount", "currency"]);
  const rate = rates.find((r) => r.currency === currency)?.mid ?? 0;
  const n = Number(amount.replace(/,/g, ""));
  return (
    <FormProvider {...form}>
    <div className="grid items-end gap-3 sm:grid-cols-3">
      <Field label={t.amount}><Input className="input num" name="amount" inputMode="decimal" placeholder="1000" /></Field>
      <Field label={t.currency}>
        <Select className="input" name="currency">
          {rates.map((r) => <option key={r.currency} value={r.currency}>{r.currency}</option>)}
        </Select>
      </Field>
      <div className="tile">
        <div className="hint">{t.result}</div>
        <div className="text-lg font-semibold num">{Number.isFinite(n) && n > 0 ? formatBaht(n * rate) : "–"}</div>
      </div>
    </div>
    </FormProvider>
  );
}
