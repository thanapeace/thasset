/**
 * Bank of Thailand API — "Average exchange rate of commercial banks in Bangkok"
 * (Stat-ExchangeRate/v2/DAILY_AVG_EXG_RATE, header Authorization: <token>).
 * Published on business days, around 18:00 Bangkok time. The token's app must be subscribed
 * to the Exchange Rates API on https://portal.api.bot.or.th (403 otherwise).
 *
 * A row: { period, currency_id, currency_name_th, currency_name_eng,
 *          buying_sight, buying_transfer, selling, mid_rate } — THB per unit, where some
 * currencies are quoted per 100 or 1,000 units (named in currency_name_*, e.g. "(100 YEN)").
 */
export const BOT_FX_URL = "https://gateway.api.bot.or.th/Stat-ExchangeRate/v2/DAILY_AVG_EXG_RATE/";

export interface BotFxRate {
  /** YYYY-MM-DD */
  date: string;
  currency: string;
  nameTh: string | null;
  nameEn: string | null;
  /** THB per 1 unit (already divided by the quoted unit) */
  buyingSight: number | null;
  buyingTransfer: number | null;
  selling: number | null;
  mid: number | null;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Units per quote: "(100 YEN)", "ต่อ 100 เยน", "(1,000 RUPIAH)" → 100 / 1000; else 1. */
export function quotedUnit(...names: (string | null | undefined)[]): number {
  for (const n of names) {
    const m = n?.match(/(?:\(|ต่อ\s*)([\d,]{3,})\s*[^\d)]*\)?/);
    if (m) {
      const u = Number(m[1]!.replace(/,/g, ""));
      if (u > 1) return u;
    }
  }
  return 1;
}

/** Finds the data_detail rows wherever they sit in the payload. */
function detailRows(json: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if ("currency_id" in o && ("mid_rate" in o || "selling" in o)) out.push(o);
      else Object.values(o).forEach(walk);
    }
  };
  walk(json);
  return out;
}

export function parseBotFx(json: unknown): BotFxRate[] {
  return detailRows(json).flatMap((r) => {
    const currency = String(r.currency_id ?? "").trim().toUpperCase();
    const date = String(r.period ?? "").slice(0, 10);
    if (!/^[A-Z]{3}$/.test(currency) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const nameTh = r.currency_name_th ? String(r.currency_name_th).trim() : null;
    const nameEn = r.currency_name_eng ? String(r.currency_name_eng).trim() : null;
    const unit = quotedUnit(nameEn, nameTh);
    const per = (v: unknown) => { const n = num(v); return n === null ? null : n / unit; };
    const row = { date, currency, nameTh, nameEn, buyingSight: per(r.buying_sight), buyingTransfer: per(r.buying_transfer), selling: per(r.selling), mid: per(r.mid_rate) };
    return row.mid ?? row.selling ?? row.buyingTransfer ? [row] : [];
  });
}

/** Rates for every currency between two dates (YYYY-MM-DD). */
export async function fetchBotFx(token: string, start: string, end: string, fetchImpl: typeof fetch = fetch): Promise<BotFxRate[]> {
  const url = `${BOT_FX_URL}?${new URLSearchParams({ start_period: start, end_period: end })}`;
  const res = await fetchImpl(url, {
    headers: { Authorization: token, Accept: "application/json", "User-Agent": "thasset personal finance" },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error(`BOT exchange rates: HTTP ${res.status} · subscribe your app to the Exchange Rates API on portal.api.bot.or.th`);
  }
  if (!res.ok) throw new Error(`BOT exchange rates: HTTP ${res.status}`);
  return parseBotFx(await res.json());
}
