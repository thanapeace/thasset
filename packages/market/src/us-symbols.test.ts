import { describe, expect, it } from "vitest";
import { cleanSecurityName, parseNasdaqListed, parseOtherListed } from "./us-symbols";

describe("US symbol directory", () => {
  it("reads nasdaqlisted.txt", () => {
    const text = [
      "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares",
      "AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N",
      "QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N",
      "ZXZZT|NASDAQ TEST STOCK|G|Y|N|100|N|N",
      "ABCDW|Some Corp - Warrants|G|N|N|100|N|N",
      "File Creation Time: 1211202612:11||||||",
    ].join("\n");
    expect(parseNasdaqListed(text)).toEqual([
      { symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", etf: false },
      { symbol: "QQQ", name: "Invesco QQQ Trust, Series 1", exchange: "NASDAQ", etf: true },
    ]);
  });
  it("reads otherlisted.txt with Google exchange codes", () => {
    const text = [
      "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol",
      "VOO|Vanguard S&P 500 ETF|P|VOO|Y|100|N|VOO",
      "BRK.B|Berkshire Hathaway Inc. Class B Common Stock|N|BRK.B|N|100|N|BRK/B",
      "BAC$K|Bank of America Preferred|N|BACpK|N|100|N|BAC-K",
      "IEXX|Only on IEX|V|IEXX|N|100|N|IEXX",
    ].join("\n");
    expect(parseOtherListed(text)).toEqual([
      { symbol: "VOO", name: "Vanguard S&P 500 ETF", exchange: "NYSEARCA", etf: true },
      { symbol: "BRK.B", name: "Berkshire Hathaway Inc.", exchange: "NYSE", etf: false },
    ]);
  });
  it("cleans share-class boilerplate", () => {
    expect(cleanSecurityName("Alcoa Corporation Common Stock ")).toBe("Alcoa Corporation");
  });
});
