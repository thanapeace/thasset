import { describe, expect, it } from "vitest";
import { parseBotFx, quotedUnit } from "./bot-fx";

const payload = {
  result: {
    api: "Average exchange rate of commercial banks",
    data: {
      data_header: { report_name_eng: "Rates of Exchange of Commercial Banks in Bangkok Metropolis" },
      data_detail: [
        { period: "2026-12-11", currency_id: "USD", currency_name_th: "สหรัฐอเมริกา : ดอลลาร์ (USD)", currency_name_eng: "USA : DOLLAR (USD)", buying_sight: "33.6400000", buying_transfer: "33.7100000", selling: "34.0500000", mid_rate: "33.8800000" },
        { period: "2026-12-11", currency_id: "JPY", currency_name_th: "ญี่ปุ่น : เยน (JPY) (ต่อ 100 เยน)", currency_name_eng: "JAPAN : YEN (JPY) (100 YEN)", buying_sight: "21.50", buying_transfer: "21.60", selling: "22.40", mid_rate: "22.00" },
        { period: "2026-12-11", currency_id: "MMK", currency_name_th: "เมียนมา", currency_name_eng: "MYANMAR : KYAT", buying_sight: "", buying_transfer: "", selling: "", mid_rate: "" },
      ],
    },
  },
};

describe("BOT exchange rates", () => {
  it("reads rows as THB per one unit", () => {
    const rows = parseBotFx(payload);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: "2026-12-11", currency: "USD", mid: 33.88, selling: 34.05, buyingTransfer: 33.71 });
    expect(rows[1]!.currency).toBe("JPY");
    expect(rows[1]!.mid).toBeCloseTo(0.22, 6);
  });
  it("finds the quoted unit", () => {
    expect(quotedUnit("JAPAN : YEN (JPY) (100 YEN)")).toBe(100);
    expect(quotedUnit("INDONESIA : RUPIAH (IDR) (1,000 RUPIAH)")).toBe(1000);
    expect(quotedUnit("USA : DOLLAR (USD)")).toBe(1);
  });
});
