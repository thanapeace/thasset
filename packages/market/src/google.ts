/**
 * Google Finance has no public API: we read the quote page and pull the price
 * attributes. This can break whenever Google changes the page — callers must
 * treat failures as normal and fall back to the last stored / manual price.
 * Personal use only; reselling the data needs a licensed feed.
 */
export interface Quote {
  price: number;
  currency: string | null;
  ticker: string;
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The quote lives in the page's embedded data (AF_initDataCallback):
 *   stocks/ETFs: ["PTT","BKK"],"PTT Ord Shs",0,"THB",[37.8,-0.6,-1.56,...]
 *   currencies:  "USD / THB",3,null,[33.979,-0.10,...]
 * Older pages exposed data-last-price / the YMlKec label — kept as fallbacks.
 */
export function parseGoogleQuote(html: string, ticker: string): Quote {
  // currency pairs (USD-THB) and coins (BTC-USD, DOGE-USD): coin pages name it "Bitcoin (BTC / USD)"
  const fx = ticker.match(/^([A-Z0-9]{2,10})-([A-Z]{3})$/);
  if (fx) {
    const m = html.match(new RegExp(`"(?:[^"]*\\()?${fx[1]} / ${fx[2]}\\)?",\\d+,(?:null|"[A-Z]{3}"),\\[(-?[\\d.]+(?:e-?\\d+)?)`));
    const price = m ? Number(m[1]) : NaN;
    if (Number.isFinite(price) && price > 0) return { price, currency: fx[2]!, ticker };
  } else {
    const [sym, exch] = ticker.split(":");
    if (sym && exch) {
      const m = html.match(new RegExp(`\\["${esc(sym)}","${esc(exch)}"\\],"[^"]*",\\d+,(?:"([A-Z]{3})"|null),\\[(-?[\\d.]+(?:e-?\\d+)?)`));
      const price = m ? Number(m[2]) : NaN;
      if (Number.isFinite(price) && price > 0) return { price, currency: m?.[1] ?? null, ticker };
    }
  }
  const c = html.match(/data-currency-code="([A-Z]{3})"/);
  const attr = html.match(/data-last-price="([\d.,]+)"/);
  if (attr) {
    const price = Number(attr[1]!.replace(/,/g, ""));
    if (Number.isFinite(price) && price > 0) return { price, currency: c?.[1] ?? null, ticker };
  }
  const label = html.match(/class="YMlKec fxKbKc">[^\d]*([\d,]+(?:\.\d+)?)</);
  if (label) {
    const price = Number(label[1]!.replace(/,/g, ""));
    if (Number.isFinite(price) && price > 0) return { price, currency: c?.[1] ?? null, ticker };
  }
  throw new Error(`Google Finance: no price found for ${ticker} (page layout changed or ticker invalid)`);
}

/** ticker like "PTT:BKK", "VOO:NYSEARCA", "AAPL:NASDAQ", or an FX pair "USD-THB". */
export async function fetchGoogleQuote(ticker: string, fetchImpl: typeof fetch = fetch): Promise<Quote> {
  const url = `https://www.google.com/finance/quote/${encodeURIComponent(ticker).replace("%3A", ":")}?hl=en`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Google Finance ${ticker}: HTTP ${res.status}`);
      return parseGoogleQuote(await res.text(), ticker);
    } catch (e) {
      lastErr = e;
      // only retry network-level failures, not "no price found"
      if ((e as Error).message.startsWith("Google Finance")) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const cause = (lastErr as { cause?: { code?: string } })?.cause?.code;
  throw new Error(`Google Finance ${ticker}: network error${cause ? ` (${cause})` : ""}`);
}

/** THB per 1 unit of `currency`. */
export async function fetchFxToThb(currency: string, fetchImpl: typeof fetch = fetch): Promise<number> {
  if (currency === "THB") return 1;
  const q = await fetchGoogleQuote(`${currency}-THB`, fetchImpl);
  return q.price;
}
