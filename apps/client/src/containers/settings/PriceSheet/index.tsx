import { shortHoldingName } from "@thasset/core";
import type { PriceSheetStatus } from "@thasset/shared";
import { removePriceSheet, savePriceSheet, savePriceSheetHoldings } from "@/app/api/settings/actions/settings.action";
import { ActionForm } from "@/components/ActionForm";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/SubmitButton";
import { Field, Section } from "@/components/ui";
import Link from "next/link";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { priceSheetMessages } from "./messages";
import { Input, Textarea } from "@/components/Field";

/** Per-user Google Sheet (GOOGLEFINANCE, published as CSV) for holdings priced from it. */
/** `wide`: spans the whole settings grid (the admin's page, with many sections); otherwise one column. */
export async function PriceSheet({ wide = true }: { wide?: boolean } = {}) {
  const [t, s] = await Promise.all([getMessages(priceSheetMessages), api.get<PriceSheetStatus>(API.SETTINGS.PRICE_SHEET)]);
  return (
    <Section title={t.title} className={wide ? "col-span-full" : ""}>
      <p className="mb-3 text-sm text-ink-2">{t.intro}</p>
      {s.url ? (
        <p className={`mb-3 text-sm ${s.error ? "text-neg" : "text-pos"}`}>
          {s.error ? t.error(s.error) : t.status(s.found ?? 0, s.holdings)}
          {!s.error && s.missing.length ? <span className="block text-warn">{t.missing(s.missing.join(", "))}</span> : null}
        </p>
      ) : null}
      <ol className="list-decimal space-y-3 pl-5 text-sm">
        <li>
          {t.pick}
          {s.choices.length === 0 ? (
            <p className="mt-1 hint">{t.noTickers} · <Link className="underline hover:text-ink" href={PATHS.INVESTMENTS}>{t.addHolding}</Link></p>
          ) : (
            <ActionForm action={savePriceSheetHoldings} resetOnSuccess={false} className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-2">
                {s.choices.map((c) => (
                  <label key={c.id} className="chip cursor-pointer gap-1.5 has-checked:border-primary has-checked:text-primary">
                    <Input type="checkbox" name="ids" value={c.id} defaultChecked={c.useSheet} />
                    {shortHoldingName(c.name)} <span className="font-mono text-xs text-ink-3">{c.ticker}</span>
                  </label>
                ))}
              </div>
              <p className="hint">{t.pickHint}</p>
              <SubmitButton className="btn-sm">{t.pickSave}</SubmitButton>
            </ActionForm>
          )}
        </li>
        <li>
          {t.step1}
          {s.holdings === 0 ? <p className="mt-1 hint">{t.noHoldings}</p> : (
            <div className="mt-2">
              <Textarea readOnly rows={Math.min(8, s.template.split("\n").length)} value={s.template} className="input font-mono text-xs whitespace-pre" />
              <div className="mt-1"><CopyButton text={s.template} label={t.copy} copied={t.copied} /></div>
            </div>
          )}
        </li>
        <li>{t.step2}</li>
        <li>
          {t.step3}
          <ActionForm action={savePriceSheet} resetOnSuccess={false} className="mt-2 flex flex-wrap items-end gap-2">
            <Field label={t.link} className="min-w-0 flex-1">
              <Input className="input" name="url" type="url" defaultValue={s.url ?? ""} placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?output=csv" required />
            </Field>
            <SubmitButton>{t.save}</SubmitButton>
          </ActionForm>
          {s.url ? (
            <form action={removePriceSheet} className="mt-2">
              <button className="btn-sm">{t.remove}</button>
            </form>
          ) : null}
        </li>
      </ol>
    </Section>
  );
}
