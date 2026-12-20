import { describe, expect, it } from "vitest";
import { fetchGoogleQuote, isBotCheck, parseGoogleQuote, yahooSymbol } from "./google";

const botPage = '<html lang="th"><head><title>Verifying...</title></head><body></body></html>';
const yahooBody = (price: number, currency: string) => JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: price, currency } }] } });

/** A fetch stub: Google requests get `google`, Yahoo requests get `yahoo`. */
function stub(google: () => Response, yahoo: () => Response): typeof fetch {
  return (async (url: string | URL | Request) => (String(url).includes("yahoo.com") ? yahoo() : google())) as typeof fetch;
}

describe("Google bot check", () => {
  it("is recognised and named in the error", () => {
    expect(isBotCheck(botPage)).toBe(true);
    expect(() => parseGoogleQuote(botPage, "NVDA:NASDAQ")).toThrow(/bot check/);
  });
});

describe("yahooSymbol", () => {
  it("maps Google tickers to Yahoo symbols", () => {
    expect(yahooSymbol("NVDA:NASDAQ")).toBe("NVDA");
    expect(yahooSymbol("VOO:NYSEARCA")).toBe("VOO");
    expect(yahooSymbol("BRK.B:NYSE")).toBe("BRK-B");
    expect(yahooSymbol("PTT:BKK")).toBe("PTT.BK");
    expect(yahooSymbol("USD-THB")).toBe("USDTHB=X");
    expect(yahooSymbol("BTC-USD")).toBe("BTC-USD");
    expect(yahooSymbol("X:NOWHERE")).toBeNull();
  });
});

describe("fetchGoogleQuote fallback", () => {
  it("uses Yahoo when Google serves its bot check", async () => {
    const f = stub(() => new Response(botPage), () => new Response(yahooBody(141.22, "USD")));
    expect(await fetchGoogleQuote("NVDA:NASDAQ", f)).toEqual({ price: 141.22, currency: "USD", ticker: "NVDA:NASDAQ" });
  });

  it("converts London pence to pounds", async () => {
    const f = stub(() => new Response("", { status: 500 }), () => new Response(yahooBody(250, "GBp")));
    expect(await fetchGoogleQuote("VOD:LON", f)).toEqual({ price: 2.5, currency: "GBP", ticker: "VOD:LON" });
  });

  it("reports both errors when both sources fail", async () => {
    const f = stub(() => new Response(botPage), () => new Response("{}", { status: 404 }));
    await expect(fetchGoogleQuote("NVDA:NASDAQ", f)).rejects.toThrow(/bot check.*Yahoo Finance NVDA: HTTP 404/);
  });
});
