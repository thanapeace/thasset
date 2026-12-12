"use server";

import { fuzzyPrefix } from "@thasset/core";

import { revalidatePath } from "next/cache";
import type { JobResult, SaveHoldingResult, SecFund, UsSymbol } from "@thasset/shared";
import { API } from "@/constants/api";
import { api, ApiError } from "@/libs/api";
import { formBody, formId, guard, type ActionState } from "@/libs/action";
import { investmentsMessages } from "@/containers/investments/messages";
import { intlTag } from "@/i18n";
import { getLocale } from "@/i18n/server";

export async function saveHolding(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = formId(fd);
    const r = id
      ? await api.put<SaveHoldingResult>(API.HOLDINGS.BY_ID(id), formBody(fd))
      : await api.post<SaveHoldingResult>(API.HOLDINGS.ROOT, formBody(fd));
    const locale = await getLocale();
    const t = investmentsMessages[locale].action;
    let msg = id ? t.updated : t.added;
    if (r.refresh?.ok) msg += t.latestPrice(r.refresh.price.toLocaleString(intlTag(locale)), r.refresh.date);
    else if (r.refresh) msg += t.priceFailed(r.refresh.error);
    revalidatePath("/", "layout");
    return msg;
  });
}

export async function refreshOne(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  try {
    await api.post(API.HOLDINGS.REFRESH(id));
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(e);
  }
  revalidatePath("/", "layout");
}

export async function refreshAll(_: ActionState): Promise<ActionState> {
  return guard(async () => {
    const r = await api.post<JobResult>(API.HOLDINGS.REFRESH_ALL);
    revalidatePath("/", "layout");
    if (r.failed.length) throw new Error(`${r.message} — ${r.failed.slice(0, 3).map((f) => `${f.name}: ${f.error}`).join("; ")}`);
    return r.message;
  });
}

export async function deleteHolding(fd: FormData) {
  const id = formId(fd);
  if (!id) return;
  await api.delete(API.HOLDINGS.BY_ID(id));
  revalidatePath("/", "layout");
}

export async function setManualPrice(fd: FormData) {
  const id = formId(fd);
  const price = String(fd.get("price") ?? "").trim();
  if (!id || !price) return;
  try {
    await api.put(API.HOLDINGS.MANUAL_PRICE(id), { price });
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(e);
  }
  revalidatePath("/", "layout");
}

/** What picking a search result fills in on the holding form. */
export type SecurityFill = {
  name: string;
  assetType: string;
  /** "ticker" = Google Finance / the user's price sheet, whichever the form offers */
  priceSource: "ticker" | "sec";
  currency: string;
  googleTicker?: string;
  secProjId?: string;
  secFundClass?: string | null;
};
export type SecurityHit = { key: string; group: "crypto" | "us" | "fund" | "thai"; title: string; subtitle: string; etf?: boolean; fill: SecurityFill };

/** Coins Google Finance prices as SYMBOL-USD. */
const CRYPTO: [string, string][] = [
  ["BTC", "Bitcoin"], ["ETH", "Ethereum"], ["SOL", "Solana"], ["XRP", "XRP"], ["BNB", "BNB"], ["DOGE", "Dogecoin"],
  ["ADA", "Cardano"], ["TRX", "TRON"], ["AVAX", "Avalanche"], ["LINK", "Chainlink"], ["DOT", "Polkadot"], ["LTC", "Litecoin"],
  ["BCH", "Bitcoin Cash"], ["XLM", "Stellar"], ["TON", "Toncoin"], ["SUI", "Sui"], ["NEAR", "NEAR Protocol"], ["UNI", "Uniswap"],
  ["USDT", "Tether"], ["USDC", "USD Coin"],
];

/**
 * One search for the holding form: US stocks / ETFs (local Nasdaq list), Thai funds (SEC Thailand,
 * when connected), common coins, and the typed symbol as a SET stock. Each hit carries what to fill in.
 */
export async function searchSecuritiesAction(q: string): Promise<SecurityHit[]> {
  const query = q.trim().slice(0, 60);
  if (!query) return [];
  const up = query.toUpperCase();
  const quiet = async <T,>(p: Promise<T>, fallback: T) => {
    try { return await p; } catch (e) { if (e instanceof ApiError) return fallback; throw e; }
  };
  const [us, funds] = await Promise.all([
    quiet(api.get<UsSymbol[]>(API.HOLDINGS.SYMBOL_SEARCH(query)), []),
    query.length >= 2 ? quiet(api.get<SecFund[]>(API.HOLDINGS.SEC_SEARCH(query)), []) : Promise.resolve([] as SecFund[]),
  ]);
  // case-insensitive, a typo or two allowed ("bitcion", "etherium")
  const crypto: SecurityHit[] = CRYPTO
    .map(([s, n]) => ({ s, n, d: s === up ? -1 : Math.min(fuzzyPrefix(query, s) ?? 9, fuzzyPrefix(query, n) ?? 9) }))
    .filter((c) => c.d < 9)
    .sort((a, b) => a.d - b.d)
    .map(({ s, n }) => ({
      key: `c:${s}`, group: "crypto", title: s, subtitle: n,
      fill: { name: n, assetType: "crypto", priceSource: "ticker", currency: "USD", googleTicker: `${s}-USD` },
    }));
  const usHits: SecurityHit[] = us.slice(0, 8).map((s) => ({
    key: `u:${s.symbol}:${s.exchange}`, group: "us", title: s.symbol, subtitle: `${s.name} · ${s.exchange}`, etf: s.etf,
    fill: { name: s.name, assetType: s.etf ? "etf" : "foreign_stock", priceSource: "ticker", currency: "USD", googleTicker: `${s.symbol}:${s.exchange}` },
  }));
  const fundHits: SecurityHit[] = funds.slice(0, 8).map((f) => {
    const code = f.abbr + (f.fundClass ? ` (${f.fundClass})` : "");
    return {
      key: `f:${f.projId}:${f.fundClass ?? ""}`, group: "fund", title: code, subtitle: [f.nameTh ?? f.nameEn, f.company].filter(Boolean).join(" · "),
      fill: { name: code, assetType: "thai_fund", priceSource: "sec", currency: "THB", secProjId: f.projId, secFundClass: f.fundClass },
    };
  });
  // SET has no list we may download: offer what was typed as a SET symbol
  const thai: SecurityHit[] = /^[A-Z][A-Z0-9.-]{0,9}$/.test(up)
    ? [{ key: `t:${up}`, group: "thai", title: up, subtitle: "SET", fill: { name: up, assetType: "thai_stock", priceSource: "ticker", currency: "THB", googleTicker: `${up}:BKK` } }]
    : [];
  return [...crypto.slice(0, 4), ...usHits, ...fundHits, ...thai];
}
