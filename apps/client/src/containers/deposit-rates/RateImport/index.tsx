import { importRateTable } from "@/app/api/deposit-rates/actions/deposit-rate.action";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field, Section } from "@/components/ui";
import { getMessages } from "@/i18n/server";
import { rateImportMessages } from "./messages";
import { Input } from "@/components/Field";

/** BOT's official deposit product comparison (download its Excel export by hand). */
const BOT_COMPARE_URL = "https://app.bot.or.th/1213/MCPD/ProductApp/Deposit";

/** Admin: upload a deposit comparison table (CSV) → shared manual rates. */
export async function RateImport() {
  const t = await getMessages(rateImportMessages);
  return (
    <Section title={t.title} className="mb-4" actions={<span className="chip">{t.admin}</span>}>
      <p className="text-sm text-ink-2">{t.intro}</p>
      <p className="mt-2 text-sm">
        {t.botStep} <a className="btn-sm ml-1" href={BOT_COMPARE_URL} target="_blank" rel="noreferrer">{t.botLink} ↗</a>
      </p>
      <p className="mt-1 hint">{t.columns}</p>
      <ActionForm action={importRateTable} className="mt-3 flex flex-wrap items-end gap-3">
        <Field label={t.file} className="min-w-0 flex-1">
          <Input className="input" type="file" name="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Input type="checkbox" name="replace" value="true" />
          {t.replace}
        </label>
        <SubmitButton>{t.submit}</SubmitButton>
      </ActionForm>
    </Section>
  );
}
