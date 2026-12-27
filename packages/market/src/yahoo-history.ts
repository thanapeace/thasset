import { withRetry } from "./retry";

export interface HistoryBar {
  /** YYYY-MM-DD at the exchange; for monthly bars, the first day of the month */
  date: string;
  /** open and close are already adjusted for every split up to today, but not for dividends */
  open: number;
  close: number;
  /** close adjusted for splits and dividends */
  adjClose: number;
}
export interface PriceHistory {
  currency: string | null;
  bars: HistoryBar[];
  /** ratio = new shares per old share (4 for a 4:1 split, 0.1 for a 1:10 reverse split) */
  splits: { date: string; ratio: number }[];
}

interface Chart {
  chart?: {
    error?: { description?: string } | null;
    result?: {
      meta?: { currency?: string; exchangeTimezoneName?: string };
      timestamp?: number[];
      indicators?: { quote?: { open?: (number | null)[]; close?: (number | null)[] }[]; adjclose?: { adjclose?: (number | null)[] }[] };
      events?: { splits?: Record<string, { date: number; numerator: number; denominator: number }> };
    }[] | null;
  };
}

const seconds = (date: string) => Date.parse(`${date}T00:00:00Z`) / 1000;

export function parseHistory(body: unknown): PriceHistory | null {
  const r = (body as Chart).chart?.result?.[0];
  if (!r?.timestamp?.length) return null;
  // the exchange's own calendar: a monthly bar starts at local midnight, which is a different UTC time in summer
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: r.meta?.exchangeTimezoneName ?? "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
  const day = (s: number) => fmt.format(new Date(s * 1000));
  const quote = r.indicators?.quote?.[0];
  const adj = r.indicators?.adjclose?.[0]?.adjclose;
  const bars = r.timestamp.flatMap((s, i) => {
    const open = quote?.open?.[i], close = quote?.close?.[i], adjClose = adj?.[i];
    return open && close && adjClose ? [{ date: day(s), open, close, adjClose }] : [];
  });
  const splits = Object.values(r.events?.splits ?? {})
    .filter((s) => s.numerator > 0 && s.denominator > 0)
    .map((s) => ({ date: day(s.date), ratio: s.numerator / s.denominator }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return bars.length ? { currency: r.meta?.currency ?? null, bars, splits } : null;
}

/**
 * Prices between two dates (YYYY-MM-DD, both included) from Yahoo's unofficial chart endpoint.
 * null = Yahoo has none (unknown or delisted symbol, or not listed yet); throws when the request itself failed.
 */
export async function fetchHistory(
  symbol: string, from: string, to: string, interval: "1d" | "1mo",
  opts: { fetchImpl?: typeof fetch; retryWaitMs?: number } = {},
): Promise<PriceHistory | null> {
  const { fetchImpl = fetch, retryWaitMs = 1000 } = opts;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${new URLSearchParams({
    period1: String(seconds(from)), period2: String(seconds(to) + 86_400), interval, events: "split",
  })}`;
  const res = await withRetry(
    // a full browser User-Agent gets HTTP 429 from this endpoint; a bare one is served
    () => fetchImpl(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) }),
    { waitMs: retryWaitMs },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    // 400 "Data doesn't exist for startDate…": the symbol wasn't trading then
    const why = ((await res.json().catch(() => null)) as Chart | null)?.chart?.error?.description ?? "";
    if (res.status === 400 && /data doesn.t exist/i.test(why)) return null;
    throw new Error(`Yahoo Finance history ${symbol}: HTTP ${res.status}`);
  }
  return parseHistory(await res.json());
}
