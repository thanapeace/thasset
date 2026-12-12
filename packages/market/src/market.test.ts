import { describe, expect, it } from "vitest";
import { parseSecFactsheet, parseSecDividends, googleFinanceSymbol, parseGoogleQuote, parsePriceSheet, pickLatestNav, priceSheetTemplate, sheetCsvUrl } from "./index";

describe("google finance parser", () => {
  // snippets captured from the live pages (Dec 2026)
  it("reads the embedded stock quote", () => {
    const html = `data:[[[["/g/12fh0q02b",["PTT","BKK"],"PTT Ord Shs",0,"THB",[37.8,-0.6000023,-1.5625058,2,2,2],null,38.4,"#191263"]]]]`;
    expect(parseGoogleQuote(html, "PTT:BKK")).toEqual({ price: 37.8, currency: "THB", ticker: "PTT:BKK" });
  });
  it("reads a US ETF and ignores other symbols on the page", () => {
    const html = `[["SPY","NYSEARCA"],"SPDR",0,"USD",[690.1]] [["VOO","NYSEARCA"],"Vanguard S&P 500 ETF",0,"USD",[646.73,1.2]]`;
    expect(parseGoogleQuote(html, "VOO:NYSEARCA")).toEqual({ price: 646.73, currency: "USD", ticker: "VOO:NYSEARCA" });
  });
  it("reads coin quotes named like \"Bitcoin (BTC / USD)\"", () => {
    const html = '[["Bitcoin (BTC / USD)",3,null,[47539.5,602.7208,1.284111,2,2,2]]]';
    expect(parseGoogleQuote(html, "BTC-USD")).toEqual({ price: 47539.5, currency: "USD", ticker: "BTC-USD" });
    expect(parseGoogleQuote('["Dogecoin (DOGE / USD)",3,null,[0.1234,0]]', "DOGE-USD").price).toBe(0.1234);
  });
  it("reads an FX pair", () => {
    const html = `["/g/11bvvyhfml",null,"USD / THB",3,null,[33.9790023,-0.1009977,-0.2963547,4,4,2],null,34.08] ["/g/x",null,"EUR / THB",3,null,[36.702]]`;
    expect(parseGoogleQuote(html, "USD-THB")).toEqual({ price: 33.9790023, currency: "THB", ticker: "USD-THB" });
  });
  it("escapes regex characters in symbols", () => {
    const html = `[["BRK.B","NYSE"],"Berkshire",0,"USD",[480.5]]`;
    expect(parseGoogleQuote(html, "BRK.B:NYSE").price).toBe(480.5);
  });
  it("reads data-last-price", () => {
    const html = `<div class="x" data-source="BKK" data-last-price="34.25" data-currency-code="THB" data-tz-offset="25200000">`;
    expect(parseGoogleQuote(html, "PTT:BKK")).toEqual({ price: 34.25, currency: "THB", ticker: "PTT:BKK" });
  });
  it("falls back to the price label", () => {
    const html = `<div class="YMlKec fxKbKc">$1,234.50</div>`;
    expect(parseGoogleQuote(html, "X:NASDAQ").price).toBe(1234.5);
  });
  it("throws when the page has no price", () => {
    expect(() => parseGoogleQuote("<html></html>", "NOPE:BKK")).toThrow(/no price/);
  });
});

describe("sec nav", () => {
  it("picks the latest nav for the requested class", () => {
    const nav = pickLatestNav([
      { proj_id: "M1", fund_class_name: "A", nav_date: "2026-12-09", last_val: 10.1 },
      { proj_id: "M1", fund_class_name: "A", nav_date: "2026-12-10", last_val: 10.2 },
      { proj_id: "M1", fund_class_name: "D", nav_date: "2026-12-11", last_val: 9.9 },
    ], "a");
    expect(nav).toEqual({ projId: "M1", fundClass: "A", navDate: "2026-12-10", nav: 10.2 });
  });
});

describe("google sheet prices", () => {
  it("accepts only docs.google.com sheet links and turns them into CSV URLs", () => {
    expect(sheetCsvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pubhtml")).toBe("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?output=csv");
    expect(sheetCsvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=5&single=true&output=csv"))
      .toBe("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=5&single=true&output=csv");
    expect(sheetCsvUrl("https://docs.google.com/spreadsheets/d/1AbC_d-9/edit#gid=0")).toBe("https://docs.google.com/spreadsheets/d/1AbC_d-9/export?format=csv&gid=0");
    expect(sheetCsvUrl("http://docs.google.com/spreadsheets/d/x/edit")).toBeNull();
    expect(sheetCsvUrl("https://docs.google.com.evil.io/spreadsheets/d/x/edit")).toBeNull();
    expect(sheetCsvUrl("https://evil.io/?u=https://docs.google.com/spreadsheets/d/x")).toBeNull();
    expect(sheetCsvUrl("https://user@docs.google.com/spreadsheets/d/x/edit")).toBeNull();
    expect(sheetCsvUrl("not a url")).toBeNull();
  });
  it("parses the CSV, skipping errors and loading cells", () => {
    const csv = 'ticker,price,currency\r\nVOO:NYSEARCA,"1,234.50",USD\nAAPL:NASDAQ,#N/A,#N/A\nUSD-THB,33.97,THB\nMSFT:NASDAQ,Loading...,\n';
    const m = parsePriceSheet(csv);
    expect(m.get("VOO:NYSEARCA")).toEqual({ price: 1234.5, currency: "USD" });
    expect(m.get("USD-THB")).toEqual({ price: 33.97, currency: "THB" });
    expect(m.has("AAPL:NASDAQ")).toBe(false);
    expect(m.has("MSFT:NASDAQ")).toBe(false);
  });
  it("works without a header row", () => {
    expect(parsePriceSheet("voo:nysearca,500,USD").get("VOO:NYSEARCA")?.price).toBe(500);
  });
  it("builds a paste-ready template", () => {
    expect(googleFinanceSymbol("VOO:NYSEARCA")).toBe("NYSEARCA:VOO");
    expect(googleFinanceSymbol("usd-thb")).toBe("CURRENCY:USDTHB");
    expect(priceSheetTemplate(["VOO:NYSEARCA"], ["USD", "THB"]).split("\n")).toEqual([
      "ticker\tprice\tcurrency",
      'VOO:NYSEARCA\t=GOOGLEFINANCE("NYSEARCA:VOO")\t=GOOGLEFINANCE("NYSEARCA:VOO","currency")',
      'USD-THB\t=GOOGLEFINANCE("CURRENCY:USDTHB")\tTHB',
    ]);
  });
});

describe("SEC dividend history", () => {
  it("reads payments per unit and skips bad rows", () => {
    const rows = parseSecDividends([
      { proj_id: "M0512_2546", class_abbr_name: "1AMSET50-ID", book_close_date: "2024-01-25 00:00:00.0000000", dividend_date: "2024-02-05 00:00:00.0000000", dividend_value: 0.15 },
      { proj_id: "M0512_2546", class_abbr_name: "1AMSET50-ID", dividend_date: "", dividend_value: 0.2 },
    ]);
    expect(rows).toEqual([{ projId: "M0512_2546", fundClass: "1AMSET50-ID", bookCloseDate: "2024-01-25", payDate: "2024-02-05", perUnit: 0.15 }]);
  });
});

describe("SEC factsheet", () => {
  it("keeps the newest snapshot for the wanted class", () => {
    const f = parseSecFactsheet({
      perf: [
        { fund_class_name: "K-USA-A(A)", start_date: "2026-09-29", performance_type_desc: "ผลตอบแทนกองทุนรวม", reference_period: "1 year", performance_value: "9" },
        { fund_class_name: "K-USA-A(A)", start_date: "2026-10-30", performance_type_desc: "ผลตอบแทนกองทุนรวม", reference_period: "1 year", performance_value: "-11.47" },
        { fund_class_name: "K-USA-A(A)", start_date: "2026-10-30", performance_type_desc: "ผลตอบแทนกองทุนรวม", reference_period: "3 months", performance_value: "1.49" },
        { fund_class_name: "K-USA-A(A)", start_date: "2026-10-30", performance_type_desc: "ความผันผวนของกองทุนรวม", reference_period: "1 year", performance_value: "18.07" },
        { fund_class_name: "K-USA-A(D)", start_date: "2026-10-30", performance_type_desc: "ผลตอบแทนกองทุนรวม", reference_period: "1 year", performance_value: "5" },
      ],
      fees: [{ fund_class_name: "K-USA-A(A)", start_date: "2026-10-30", fee_type_desc: "ค่าธรรมเนียมการจัดการ (Management Fee)", rate: 2.68, actual_value: 1.6 }],
      alloc: [{ start_date: "2026-10-30", asset_seq: 2, asset_name: "เงินฝาก", asset_ratio: 2.16 }, { start_date: "2026-10-30", asset_seq: 1, asset_name: "หน่วยของกองทุนรวม", asset_ratio: 101.86 }],
      top: [], risk: [{ start_date: "2026-10-30", risk_spectrum: "RS6", risk_spectrum_desc: "ตราสารทุน" }],
      bench: [{ start_date: "2026-10-30", group_seq: 1, benchmark: "ดัชนี S&P 500" }], urls: [],
    }, "K-USA-A(A)");
    expect(f.asOf).toBe("2026-10-30");
    expect(f.returns.map((r) => r.period)).toEqual(["3 months", "1 year"]);
    expect(f.returns[1]).toMatchObject({ fund: -11.47, volatility: 18.07, benchmark: null });
    expect(f.fees[0]).toEqual({ name: "ค่าธรรมเนียมการจัดการ (Management Fee)", max: 2.68, actual: 1.6 });
    expect(f.allocation[0]!.name).toBe("หน่วยของกองทุนรวม");
    expect(f.risk?.level).toBe(6);
    expect(f.benchmarks).toEqual(["ดัชนี S&P 500"]);
  });
});
