import { describe, expect, it } from "vitest";
import { isBotProductTable, parseBotProductTable, thaiDate, topTier } from "./bot-products";

// field names down column A, one product per column (as in the BOT export)
const grid = [
  ["ข้อมูล ณ วันที่ 12 ธ.ค. 2569"],
  ["ผู้ให้บริการ", "เกียรตินาคินภัทร", "ทิสโก้", "ธนาคารแห่งประเทศจีน (ไทย)", "ธนาคารแห่งประเทศจีน (ไทย)", "ธ.ก.ส."],
  ["ผลิตภัณฑ์", "เงินฝากออมทรัพย์\nเงินฝากออมทรัพย์ KKP Dime! save", "เงินฝากประจำ\nปลอดภาษี 36 เดือน", "เงินฝากประจำ\nเงินฝากประจำ 12 เดือน", "เงินฝากประจำ\nเงินฝากประจำ 6 เดือน USD", "สลากประจำ\nสลากออมทรัพย์"],
  ["อัตราดอกเบี้ยต่อปี", "0.2% - 3%", "2.2%", "0.8% - 5%", "1%", "1%"],
  ["อัตราดอกเบี้ย ตามเงื่อนไข", "อัตราดอกเบี้ยต่ำสุดและสูงสุด 0.20% - 3.00%*\nยอดเงินฝากไม่เกิน 10,000 บาท ดอกเบี้ย 3.00%", "", "", "", ""],
  ["ดอกเบี้ยปลอดภาษี", "", "ปลอดภาษี", "ไม่ปลอดภาษี", "", ""],
  ["ระยะเวลาจ่ายดอกเบี้ย", "ทุกเดือน", "เมื่อครบกำหนดฝาก", "เมื่อครบกำหนดฝาก", "", ""],
  ["ระยะเวลาฝากที่กำหนด", "ไม่กำหนด", "36 เดือน\nต้องฝากทุกเดือน", "3 - 12 เดือน", "", ""],
  ["จำนวนเงินเปิดบัญชีขั้นต่ำ", "ไม่กำหนด", "1,000 บาท/เดือน", "1,000 บาท", "", ""],
  ["จำนวนเงินฝากสูงสุด", "ไม่กำหนด", "16,500 บาท/เดือน", "ไม่กำหนด", "", ""],
  ["Website ผลิตภัณฑ์ (Link)", "www.kkpfg.com", "https://www.tisco.co.th", "", "", ""],
];

describe("parseBotProductTable", () => {
  const t = parseBotProductTable(grid);
  const by = (p: string) => t.rates.find((r) => r.product.includes(p))!;

  it("recognises the export and its date", () => {
    expect(isBotProductTable(grid)).toBe(true);
    expect(t.asOf).toBe("2026-12-12");
  });
  it("skips foreign currency and lottery bonds", () => {
    expect(t.rates).toHaveLength(3);
    expect(t.skipped.map((s) => s.reason)).toEqual(["foreign_currency", "not_deposit"]);
  });
  it("uses the top tier with its balance cap", () => {
    expect(by("Dime")).toMatchObject({ institution: "เกียรตินาคินภัทร", productType: "digital_savings", rate: 0.03, maxDeposit: 10_000, sourceUrl: "https://www.kkpfg.com" });
  });
  it("tax-free monthly plans keep the monthly limits as conditions", () => {
    expect(by("ปลอดภาษี")).toMatchObject({ productType: "tax_free", termMonths: 36, rate: 0.022, minDeposit: null, maxDeposit: null });
    expect(by("ปลอดภาษี").conditions).toContain("16,500 บาท/เดือน");
  });
  it("an unexplained range uses the base rate; term falls back to the name", () => {
    expect(by("12 เดือน")).toMatchObject({ rate: 0.008, termMonths: 12, productType: "fixed" });
    expect(by("12 เดือน").conditions).toContain("0.80%–5.00%");
  });
});

describe("brands", () => {
  it("files Krungsri's Kept under Kept by Krungsri", () => {
    const g = [
      ["ผู้ให้บริการ", "กรุงศรีอยุธยา"],
      ["ผลิตภัณฑ์", "เงินฝากออมทรัพย์\nKept"],
      ["อัตราดอกเบี้ยต่อปี", "0.1%"],
      ["ต้องซื้อ / ใช้ผลิตภัณฑ์อื่น\nควบคู่กับการเปิดบัญชี", "ใช้บริการคู่กับ Kept application เท่านั้น"],
    ];
    const r = parseBotProductTable(g).rates[0]!;
    expect(r.details?.[0]?.items.map((i) => i.label)).toContain("อัตราดอกเบี้ยต่อปี");
    expect(r).toMatchObject({
      institution: "Kept by Krungsri", productType: "digital_savings", requires: "ใช้บริการคู่กับ Kept application เท่านั้น",
    });
  });
});

describe("helpers", () => {
  it("thaiDate", () => expect(thaiDate("ข้อมูล ณ วันที่ 1 ม.ค. 2570")).toBe("2027-01-01"));
  it("topTier", () => {
    expect(topTier("วงเงินฝากส่วนที่เกิน 9 แสนบาท ถึง 1 ล้านบาท 5.55%", 0.0555)).toEqual({ min: 900_000, max: 1_000_000 });
    expect(topTier("ยอดเงินฝาก 20,000 บาทแรก ดอกเบี้ย 4% ต่อปี", 0.04)).toEqual({ min: null, max: 20_000 });
    expect(topTier("70,001 - 100,000 บาท : 1.75% (เฉลี่ย 0.25% - 1.75%)", 0.0175)).toEqual({ min: 70_001, max: 100_000 });
    expect(topTier("0.20% - 3.00%* ขึ้นกับยอดเงินฝาก", 0.03)).toBeNull();
  });
});
