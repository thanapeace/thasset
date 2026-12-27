"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { PATHS } from "@/constants/path";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { saveHolding, type SecurityHit } from "@/app/api/investments/actions/holding.action";
import { LABELS } from "@/constants/labels";
import { investmentsMessages } from "@/containers/investments/messages";
import { SecuritySearch } from "@/containers/investments/SecuritySearch";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";
import { Input, Select } from "@/components/Field";

type Source = "google" | "sheet" | "sec" | "manual";

/** Best price source + currency for each asset type; picked when the type changes (still editable). */
const DEFAULTS: Record<string, { source: Source; currency?: string }> = {
  thai_fund: { source: "sec", currency: "THB" },
  foreign_fund: { source: "sec", currency: "THB" }, // Thai feeder funds are on SEC
  thai_stock: { source: "google", currency: "THB" },
  foreign_stock: { source: "sheet", currency: "USD" }, // Google Finance when the user has no sheet
  etf: { source: "sheet", currency: "USD" },
  crypto: { source: "google", currency: "USD" },
  gold: { source: "manual", currency: "THB" },
  bond: { source: "manual", currency: "THB" },
  other: { source: "manual" },
};

export type HoldingInitial = {
  id: number; name: string; assetType: string; priceSource: "google" | "sheet" | "sec" | "manual"; googleTicker: string | null;
  secProjId: string | null; secFundClass: string | null; units: number; cost: number; costLocal?: number | null; currency: string;
  manualPrice: string | null; note: string | null;
  dcaAmount: string; dcaFrequency: "monthly" | "weekly"; dcaDay: number | null; dcaAccountId: number | null; dcaEndDate: string | null;
};

type HoldingFields = {
  name: string; assetType: string; priceSource: Source; currency: string;
  googleTicker: string; secProjId: string; secFundClass: string;
  dcaAmount: string; dcaFrequency: "monthly" | "weekly";
};

export function HoldingForm({ initial, hasSheet = false, accounts = [] }: {
  initial?: HoldingInitial;
  /** accounts the DCA can be debited from */
  accounts?: { id: number; name: string }[];
  /** the user linked a price sheet in Settings: only then is "Google Sheets" offered */
  hasSheet?: boolean;
}) {
  const t = useMessages(investmentsMessages).form;
  const c = useMessages(common);
  const assetLabel = useMessages(LABELS).asset;
  const startType = initial?.assetType ?? "thai_stock";
  // no sheet linked → Google Finance instead (a holding already on "sheet" keeps it so editing doesn't change it)
  const offerSheet = hasSheet || initial?.priceSource === "sheet";
  const sourceFor = (type: string): Source => {
    const s = DEFAULTS[type]?.source ?? "manual";
    return s === "sheet" && !offerSheet ? "google" : s;
  };
  // the ticker / fund the price comes from is never typed: always picked from the search
  const form = useForm<HoldingFields>({
    defaultValues: {
      name: initial?.name ?? "", assetType: startType, priceSource: initial?.priceSource ?? sourceFor(startType),
      currency: initial?.currency ?? "THB", googleTicker: initial?.googleTicker ?? "",
      secProjId: initial?.secProjId ?? "", secFundClass: initial?.secFundClass ?? "",
      dcaAmount: initial ? String(Number(initial.dcaAmount) || "") : "", dcaFrequency: initial?.dcaFrequency ?? "monthly",
    },
  });
  const [assetType, source, ticker, projId, fundClass, dcaAmount, dcaFrequency, currency] =
    form.watch(["assetType", "priceSource", "googleTicker", "secProjId", "secFundClass", "dcaAmount", "dcaFrequency", "currency"]);
  const fund = projId ? { projId, fundClass: fundClass || null } : null;
  const set = <K extends keyof HoldingFields>(k: K, v: HoldingFields[K]) =>
    form.setValue(k, v as never, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  const pick = ({ fill }: SecurityHit) => {
    set("name", fill.name);
    set("assetType", fill.assetType);
    set("currency", fill.currency);
    if (fill.priceSource === "sec" && fill.secProjId) {
      set("priceSource", "sec");
      set("secProjId", fill.secProjId);
      set("secFundClass", fill.secFundClass ?? "");
    } else if (fill.googleTicker) {
      set("priceSource", sourceFor(fill.assetType) === "sheet" ? "sheet" : "google");
      set("googleTicker", fill.googleTicker);
    }
  };
  const hasDca = Number(dcaAmount) > 0;
  const perMonth = dcaFrequency === "weekly" ? (Number(dcaAmount) * 52) / 12 : Number(dcaAmount);
  /** a new asset type brings its usual price source and currency */
  const pickType = (type: string) => {
    const d = DEFAULTS[type];
    if (!d) return;
    set("priceSource", sourceFor(type));
    if (d.currency) set("currency", d.currency);
  };
  const byTicker = source === "google" || source === "sheet";
  return (
    <ActionForm form={form} action={saveHolding} resetOnSuccess={!initial} className="grid-fluid-4" data-testid="holding-form">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <Field label={t.search} className="col-span-full">
        <SecuritySearch onPick={pick} labels={{ placeholder: t.searchPlaceholder, searching: t.searching, notFound: t.searchNotFound, groups: t.groups }} />
        <span className="mt-1 block hint">{t.searchHint}</span>
      </Field>
      <Field label={t.name}><Input className="input" name="name" placeholder={t.namePlaceholder} required /></Field>
      <Field label={t.assetType}>
        <Select className="input" name="assetType" onChange={(e) => pickType(e.target.value)}>
          {Object.entries(assetLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label={t.priceSource}>
        <Select className="input" name="priceSource">
          {offerSheet ? <option value="sheet">{t.srcSheet}</option> : null}
          <option value="google">{t.srcGoogle}</option>
          <option value="sec">{t.srcSec}</option>
          <option value="manual">{t.srcManual}</option>
        </Select>
      </Field>
      {byTicker || source === "sec" ? (
        <Field label={t.picked}>
          {byTicker ? <input type="hidden" {...form.register("googleTicker")} /> : null}
          {source === "sec" ? (
            <>
              <input type="hidden" {...form.register("secProjId")} />
              <input type="hidden" {...form.register("secFundClass")} />
            </>
          ) : null}
          {(byTicker ? ticker : fund) ? (
            <div className="input flex items-center gap-2 bg-surface-2 text-ink-2">
              <span className="font-medium text-ink">{byTicker ? ticker : fund!.projId}</span>
              {!byTicker && fund?.fundClass ? <span className="text-xs">{fund.fundClass}</span> : null}
            </div>
          ) : <div className="input bg-surface-2 text-ink-3">{t.pickFirst}</div>}
          {source === "sheet" ? <span className="mt-1 block hint">{t.sheetHint}</span> : null}
          {!offerSheet && byTicker && (assetType === "foreign_stock" || assetType === "etf") ? (
            <Link href={PATHS.SETTINGS} className="mt-1 block hint underline hover:text-ink">{t.sheetOffer}</Link>
          ) : null}
        </Field>
      ) : (
        <Field label={t.manualPrice}><Input className="input num" name="manualPrice" inputMode="decimal" defaultValue={initial?.manualPrice ?? ""} placeholder="10" required /></Field>
      )}
      <Field label={t.units}><Input className="input num" name="units" inputMode="decimal" defaultValue={initial?.units ?? ""} placeholder="100" required /></Field>
      <Field label={t.currency}>
        <Select className="input" name="currency">
          {["THB", "USD", "EUR", "JPY", "HKD", "SGD", "CNY", "GBP"].map((c) => <option key={c}>{c}</option>)}
        </Select>
      </Field>
      {currency === "THB" ? (
        <Field label={t.costTotal}><Input className="input num" name="costTotal" inputMode="decimal" defaultValue={initial?.cost ?? ""} placeholder="20000" required /></Field>
      ) : (
        <>
          <Field label={t.costIn(currency)}><Input className="input num" name="costLocal" inputMode="decimal" defaultValue={initial?.costLocal ?? ""} placeholder="1000" /></Field>
          <Field label={t.costTotal}>
            <Input className="input num" name="costTotal" inputMode="decimal" defaultValue={initial?.cost ?? ""} placeholder="20000" />
            <span className="mt-1 block hint">{t.costThbHint}</span>
          </Field>
        </>
      )}
      <div className="col-span-full mt-1 border-t border-line pt-3">
        <h3 className="text-base font-semibold">{t.dca.title}</h3>
        <p className="hint">{t.dca.titleHint}</p>
      </div>
      <Field label={t.dca.amount}>
        <Input className="input num" name="dcaAmount" inputMode="decimal" placeholder="1000" />
        {hasDca && dcaFrequency === "weekly" ? <span className="mt-1 block hint">{t.dca.perMonth(Math.round(perMonth).toLocaleString())}</span> : null}
      </Field>
      <Field label={t.dca.frequency}>
        <Select className="input" name="dcaFrequency">
          <option value="monthly">{t.dca.monthly}</option>
          <option value="weekly">{t.dca.weekly}</option>
        </Select>
      </Field>
      <Field label={t.dca.account}>
        <Select className="input" name="dcaAccountId" defaultValue={initial?.dcaAccountId ?? ""}>
          <option value="">{t.dca.noAccount}</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        {hasDca ? <span className="mt-1 block hint">{t.dca.accountHint}</span> : null}
      </Field>
      {hasDca ? (
        <>
          <Field label={dcaFrequency === "weekly" ? t.dca.weekday : t.dca.dayOfMonth}>
            {/* key: switching frequency resets the day to a valid one */}
            <Select key={dcaFrequency} className="input" name="dcaDay"
              defaultValue={initial?.dcaFrequency === dcaFrequency && initial.dcaDay ? initial.dcaDay : dcaFrequency === "weekly" ? 1 : 1}>
              {dcaFrequency === "weekly"
                ? t.dca.weekdays.map((w, i) => <option key={w} value={i + 1}>{w}</option>)
                : Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i === 30 ? t.dca.lastDay : t.dca.day(i + 1)}</option>)}
            </Select>
          </Field>
          <Field label={t.dca.endDate}>
            <Input className="input" type="date" name="dcaEndDate" defaultValue={initial?.dcaEndDate ?? ""} />
            <span className="mt-1 block hint">{t.dca.endHint}</span>
          </Field>
        </>
      ) : null}
      <Field label={t.note} className="sm:col-span-2 lg:col-span-2"><Input className="input" name="note" defaultValue={initial?.note ?? ""} placeholder={t.notePlaceholder} /></Field>
      <div className="form-actions"><SubmitButton>{initial ? c.save : c.add}</SubmitButton></div>
    </ActionForm>
  );
}
