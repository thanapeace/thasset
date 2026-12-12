/**
 * Prices from the user's own Google Sheet: GOOGLEFINANCE() formulas, published to the web as CSV.
 * Steadier than reading Google Finance pages, and free. Layout (header row, then one row per ticker):
 *
 *   ticker        | price                              | currency
 *   VOO:NYSEARCA  | =GOOGLEFINANCE("NYSEARCA:VOO")     | =GOOGLEFINANCE("NYSEARCA:VOO","currency")
 *   USD-THB       | =GOOGLEFINANCE("CURRENCY:USDTHB")  | THB
 *
 * Column A uses the same ticker the holding has ("SYMBOL:EXCHANGE", FX as "USD-THB").
 */

export interface SheetQuote {
  price: number;
  currency: string | null;
}
/** Upper-cased ticker -> quote. */
export type PriceSheet = Map<string, SheetQuote>;

/**
 * A pasted Google Sheets link -> its CSV URL, or null if it isn't one. Only docs.google.com
 * spreadsheet links are accepted, so the server can't be pointed at arbitrary hosts.
 * - published:  /spreadsheets/d/e/<id>/pubhtml | /pub?…   -> /pub?output=csv (keeps gid)
 * - shared:     /spreadsheets/d/<id>/edit#gid=N            -> /export?format=csv&gid=N ("anyone with the link")
 */
export function sheetCsvUrl(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com" || u.username || u.password || u.port) return null;
  const gid = u.searchParams.get("gid") ?? u.hash.match(/gid=(\d+)/)?.[1] ?? null;
  const pub = u.pathname.match(/^\/spreadsheets\/d\/e\/([\w-]+)\/pub(html)?$/);
  if (pub) {
    const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub`);
    if (gid) out.searchParams.set("gid", gid);
    if (gid) out.searchParams.set("single", "true");
    out.searchParams.set("output", "csv");
    return out.toString();
  }
  const doc = u.pathname.match(/^\/spreadsheets\/d\/([\w-]+)(\/.*)?$/);
  if (doc && doc[1] !== "e") {
    const out = new URL(`https://docs.google.com/spreadsheets/d/${doc[1]}/export`);
    out.searchParams.set("format", "csv");
    if (gid) out.searchParams.set("gid", gid);
    return out.toString();
  }
  return null;
}

/** RFC 4180-ish CSV (quoted fields, doubled quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const num = (s: string | undefined) => {
  const n = Number((s ?? "").replace(/[,\s]/g, "").replace(/^[^\d.-]+/, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** CSV -> quotes. Header names "ticker/symbol", "price", "currency" pick the columns; else A, B, C. Errors (#N/A, Loading…) are skipped. */
export function parsePriceSheet(csv: string): PriceSheet {
  const rows = parseCsv(csv).filter((r) => r.some((c) => c.trim()));
  const out: PriceSheet = new Map();
  if (!rows.length) return out;
  const head = rows[0]!.map((c) => c.trim().toLowerCase());
  const hasHeader = head.some((c) => /^(ticker|symbol|price|currency)$/.test(c));
  const col = (re: RegExp, fallback: number) => (hasHeader ? Math.max(head.findIndex((c) => re.test(c)), -1) : fallback);
  const t = hasHeader ? Math.max(col(/^(ticker|symbol)$/, 0), 0) : 0;
  const p = hasHeader ? col(/^price$/, 1) : 1;
  const c = hasHeader ? col(/^currency$/, 2) : 2;
  for (const r of hasHeader ? rows.slice(1) : rows) {
    const ticker = r[t]?.trim().toUpperCase();
    const price = p >= 0 ? num(r[p]) : null;
    if (!ticker || price === null) continue;
    const cur = c >= 0 ? r[c]?.trim().toUpperCase() : "";
    out.set(ticker, { price, currency: cur && /^[A-Z]{3}$/.test(cur) ? cur : null });
  }
  return out;
}

export async function fetchPriceSheet(link: string, fetchImpl: typeof fetch = fetch): Promise<PriceSheet> {
  const url = sheetCsvUrl(link);
  if (!url) throw new Error("Google Sheets: not a docs.google.com spreadsheet link");
  const res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { Accept: "text/csv" } });
  if (!res.ok) throw new Error(`Google Sheets: HTTP ${res.status} (publish the sheet to the web as CSV)`);
  const type = res.headers.get("content-type") ?? "";
  const text = (await res.text()).slice(0, 1_000_000);
  if (type.includes("text/html") || /^\s*<!doctype html/i.test(text)) throw new Error("Google Sheets: got a web page, not CSV (publish the sheet to the web as CSV)");
  return parsePriceSheet(text);
}

/** Holding ticker -> GOOGLEFINANCE symbol: "VOO:NYSEARCA" -> "NYSEARCA:VOO", "USD-THB" -> "CURRENCY:USDTHB". */
export function googleFinanceSymbol(ticker: string): string {
  const fx = ticker.match(/^([A-Z]{3})-([A-Z]{3})$/i);
  if (fx) return `CURRENCY:${fx[1]!.toUpperCase()}${fx[2]!.toUpperCase()}`;
  const [sym, exch] = ticker.split(":");
  return exch ? `${exch}:${sym}` : ticker;
}

/** Tab-separated template to paste at A1 of a new sheet (Sheets evaluates the formulas). */
export function priceSheetTemplate(tickers: string[], currencies: string[]): string {
  const lines = ["ticker\tprice\tcurrency"];
  for (const t of [...new Set(tickers.map((x) => x.trim()).filter(Boolean))]) {
    const s = googleFinanceSymbol(t);
    lines.push(`${t}\t=GOOGLEFINANCE("${s}")\t=GOOGLEFINANCE("${s}","currency")`);
  }
  for (const c of [...new Set(currencies)].filter((x) => x && x !== "THB")) {
    lines.push(`${c}-THB\t=GOOGLEFINANCE("${googleFinanceSymbol(`${c}-THB`)}")\tTHB`);
  }
  return lines.join("\n");
}
