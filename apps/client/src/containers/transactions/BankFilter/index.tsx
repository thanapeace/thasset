"use client";

import { Select } from "@/components/Field";

export type BankOption = { value: string; label: string };

/** Bank / account picker for the transaction list; applies as soon as something is chosen. */
export function BankFilter({ label, all, groups, value }: {
  label: string; all: string; groups: { label: string; options: BankOption[] }[]; value: string;
}) {
  return (
    <Select key={value} className="input h-8 w-auto max-w-48 py-1" name="bank" aria-label={label} defaultValue={value}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      <option value="">{all}</option>
      {groups.filter((g) => g.options.length).map((g) => (
        <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
      ))}
    </Select>
  );
}
