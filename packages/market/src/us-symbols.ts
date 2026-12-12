/**
 * US-listed stocks and ETFs from Nasdaq Trader's public symbol directory (two pipe-separated
 * files, refreshed daily): nasdaqlisted.txt (Nasdaq) and otherlisted.txt (NYSE, NYSE American,
 * NYSE Arca, Cboe BZX …). Exchanges are named the way Google Finance tickers are written
 * ("AAPL:NASDAQ", "VOO:NYSEARCA"), which is how holdings are priced.
 */

export const NASDAQ_LISTED_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt";
export const OTHER_LISTED_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt";

export interface UsSymbol {
  symbol: string;
  /** company / fund name without the share-class boilerplate */
  name: string;
  /** Google Finance exchange code */
  exchange: string;
  etf: boolean;
}

/** otherlisted.txt exchange letter → Google Finance code (IEX-only listings are left out). */
const OTHER_EXCHANGE: Record<string, string> = { N: "NYSE", A: "NYSEAMERICAN", P: "NYSEARCA", Z: "BATS" };

/** "Apple Inc. - Common Stock" → "Apple Inc." */
export function cleanSecurityName(name: string): string {
  return name
    .split(" - ")[0]!
    .replace(/\s+(Class [A-Z] )?(Common Stock|Ordinary Shares|Common Shares|American Depositary Shares).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function rows(text: string): Record<string, string>[] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l && !l.startsWith("File Creation Time"));
  const head = (lines.shift() ?? "").split("|");
  return lines.map((l) => {
    const cells = l.split("|");
    return Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? "").trim()]));
  });
}

/** Plain share symbols only: preferred shares ("$"), warrants / rights / units and test issues are skipped. */
const usable = (symbol: string, name: string) =>
  /^[A-Z][A-Z0-9.]{0,9}$/.test(symbol) && !/\b(warrants?|rights?|units?)\b/i.test(name);

export function parseNasdaqListed(text: string): UsSymbol[] {
  return rows(text)
    .filter((r) => r["Test Issue"] !== "Y" && usable(r.Symbol ?? "", r["Security Name"] ?? ""))
    .map((r) => ({ symbol: r.Symbol!, name: cleanSecurityName(r["Security Name"]!), exchange: "NASDAQ", etf: r.ETF === "Y" }));
}

export function parseOtherListed(text: string): UsSymbol[] {
  return rows(text)
    .filter((r) => r["Test Issue"] !== "Y" && OTHER_EXCHANGE[r.Exchange ?? ""] && usable(r["ACT Symbol"] ?? "", r["Security Name"] ?? ""))
    .map((r) => ({
      symbol: r["ACT Symbol"]!, name: cleanSecurityName(r["Security Name"]!),
      exchange: OTHER_EXCHANGE[r.Exchange!]!, etf: r.ETF === "Y",
    }));
}

/** Both files, parsed. Throws when either can't be fetched (so a partial list never replaces a full one). */
export async function fetchUsSymbols(fetchImpl: typeof fetch = fetch): Promise<UsSymbol[]> {
  const get = async (url: string) => {
    const res = await fetchImpl(url, { headers: { "User-Agent": "thasset personal finance" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
    return res.text();
  };
  const [nasdaq, other] = await Promise.all([get(NASDAQ_LISTED_URL), get(OTHER_LISTED_URL)]);
  const list = [...parseNasdaqListed(nasdaq), ...parseOtherListed(other)];
  if (list.length < 5_000) throw new Error(`only ${list.length} symbols: the files look incomplete`);
  return list;
}
