"use client";

import { createContext, useContext } from "react";
import { noNegZero } from "@thasset/core";
import { CURRENCY_NAME_TH, type DisplayCurrency, type UnitStyle } from "@/constants/currency";
import { formatDate, intlTag } from "@/i18n";
import { useLocale } from "@/i18n/client";

export interface DisplayCurrencyValue {
  currency: DisplayCurrency;
  unit: UnitStyle;
  /** THB per 1 unit of `currency` (1 for THB); null when no rate is stored, then figures stay in THB */
  rate: number | null;
  /** date of the BOT rate used */
  rateDate: string | null;
}

const Ctx = createContext<DisplayCurrencyValue>({ currency: "THB", unit: "symbol", rate: 1, rateDate: null });

/** Set once in the app layout from the cookies and the latest BOT rate. */
export function DisplayCurrencyProvider({ value, children }: { value: DisplayCurrencyValue; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDisplayCurrency() {
  return useContext(Ctx);
}

const fractionCache = new Map<string, number>();
function minorDigits(currency: string) {
  let d = fractionCache.get(currency);
  if (d === undefined) {
    d = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    fractionCache.set(currency, d);
  }
  return d;
}

/**
 * A THB amount in a summary card, shown in the user's display currency and unit style
 * (symbol / name / code / none). Converted figures carry "≈" and the rate in a tooltip.
 */
export function DisplayMoney({ value, digits = 2, signed = false, className = "", currency: own }: {
  value: number | null | undefined;
  digits?: 0 | 2;
  signed?: boolean;
  className?: string;
  /** `value` is already in this currency (an account in another currency): shown as is, not converted */
  currency?: string;
}) {
  const locale = useLocale();
  const shown = useDisplayCurrency();
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className={`num text-ink-3 ${className}`}>–</span>;
  const native = own !== undefined && own !== "THB";
  const { rateDate } = shown;
  // a foreign amount always says which currency it is in
  const unit = native && shown.unit === "none" ? "code" : shown.unit;
  const wanted = shown.currency;
  const rate = native ? 1 : shown.rate;

  // no rate for the chosen currency: stay in baht rather than show a wrong figure
  const currency: string = native ? own : rate ? wanted : "THB";
  const converted = native || currency === "THB" ? value : value / rate!;
  const d = Math.min(digits, minorDigits(currency));
  const v = noNegZero(converted, d);
  const tone = signed ? (v > 0 ? "text-pos" : v < 0 ? "text-neg" : "") : "";
  const sign = v < 0 ? "-" : signed && v > 0 ? "+" : "";
  const amount = new Intl.NumberFormat(intlTag(locale), { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(v));

  let before = "";
  let after = "";
  if (unit === "symbol") {
    before = new Intl.NumberFormat(intlTag(locale), { style: "currency", currency, currencyDisplay: "narrowSymbol" })
      .formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
  } else if (unit === "code") {
    after = currency;
  } else if (unit === "name") {
    after = locale === "th" && currency in CURRENCY_NAME_TH ? CURRENCY_NAME_TH[currency as DisplayCurrency]
      : new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "name" })
        .formatToParts(Math.abs(v) === 1 ? 1 : 2).find((p) => p.type === "currency")?.value ?? currency;
  }
  const isConverted = !native && currency !== "THB";
  const title = isConverted && rate
    ? `${new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 2 }).format(value)} THB · 1 ${currency} = ${rate.toFixed(4)} THB${rateDate ? ` (${formatDate(locale, rateDate)})` : ""}`
    : undefined;

  return (
    <span className={`num whitespace-nowrap ${tone} ${className}`} title={title}>
      {isConverted ? <span className="mr-0.5 opacity-60">≈</span> : null}
      {sign}
      {before ? <span className="mr-0.5 text-[0.8em] font-medium opacity-75">{before}</span> : null}
      {amount}
      {after ? <span className="ml-1 text-[0.6em] font-medium opacity-70">{after}</span> : null}
    </span>
  );
}
