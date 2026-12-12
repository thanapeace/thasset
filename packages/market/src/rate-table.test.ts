import { describe, expect, it } from "vitest";
import { parseRateTable, rateConditions, thaiAmount } from "./rate-table";

const CSV = `﻿เงิน 10 ล้านบาท ฝากให้ได้ดอกเบี้ยสูงสุด,,,,,,,
,,,,,,,
จำนวนเงิน (บาท),สถาบันการเงิน,บัญชี,อัตราดอกเบี้ยก่อนหักภาษี,อัตราดอกเบี้ยหลังหักภาษี,การจ่ายดอกเบี้ย,หมายเหตุ,ประเภทดอกเบี้ย
"฿10,000.00",KKP,Dime,3.000%,,6 เดือน,,"Cap 20,000"
"฿1,000,000.00",World,ฝากประจำ 5 ปี,3.000%,2.550%,ทุกเดือน,ควรฝาก 1 ล้านบาท ไม่ขาด,"No Cap 20,000"
"฿20,000.00",ibank,ibank e-Savings,2.200%,,6 เดือน,,"Cap 20,000"
"฿930,000.00",ClicX,Save More 2%,2.000%,,ทุกเดือน,Max 1 ล้านบาท แต่ดอกเบี้ยจะเกิน 2 หมื่น,"Cap 20,000"
รวมดอกเบี้ยรับต่อปีหลังหักภาษี,,,,,,,
,,,,,,,
จำนวนเงิน (บาท),สถาบันการเงิน,บัญชี,อัตราดอกเบี้ยก่อนหักภาษี,อัตราดอกเบี้ยหลังหักภาษี,การจ่ายดอกเบี้ย,หมายเหตุ,ประเภทดอกเบี้ย
฿0.00,ibank,ibank e-Savings,1.550%,,6 เดือน,ส่วนที่เกินจาก 2 หมื่น แต่ไม่เกิน 4 หมื่น,"Cap 20,000"
฿0.00,Thai Credit,ประจำพิเศษ 10 เดือน,1.550%,1.318%,ครบกำหนด,ฝากขั้นต่ำ 1 ล้านบาท,"No Cap 20,000"
฿0.00,SCB/KTB/KBANK,,1.250%,,,,"Cap 20,000"
฿0.00,GSB,,2.5%,,,,
`;

describe("parseRateTable", () => {
  const { rates, skipped } = parseRateTable(CSV);
  const by = (p: string) => rates.find((r) => r.product === p)!;

  it("reads every table in the file and skips title / summary rows", () => {
    expect(rates.map((r) => r.product)).toEqual(["Dime", "ฝากประจำ 5 ปี", "ibank e-Savings", "Save More 2%", "ประจำพิเศษ 10 เดือน"]);
    expect(skipped.map((s) => s.reason)).toEqual(["many_banks", "no_product"]);
  });

  it("works out type, term, rate and limits", () => {
    expect(by("Dime")).toMatchObject({ institution: "KKP", productType: "digital_savings", termMonths: null, rate: 0.03 });
    expect(by("ฝากประจำ 5 ปี")).toMatchObject({ productType: "fixed", termMonths: 60, conditions: "จ่ายดอกเบี้ยทุกเดือน" });
    expect(by("ประจำพิเศษ 10 เดือน")).toMatchObject({ productType: "special_fixed", termMonths: 10, minDeposit: 1_000_000 });
    expect(by("Save More 2%")).toMatchObject({ maxDeposit: 1_000_000, conditions: "Max 1 ล้านบาท · จ่ายดอกเบี้ยทุกเดือน" });
  });

  it("merges rate tiers of one product", () => {
    expect(by("ibank e-Savings")).toMatchObject({
      rate: 0.022, maxDeposit: 40_000,
      conditions: "จ่ายดอกเบี้ยทุก 6 เดือน · 1.55% ส่วนที่เกินจาก 2 หมื่น แต่ไม่เกิน 4 หมื่น",
    });
  });
});

describe("helpers", () => {
  it("drops advice from notes", () => {
    expect(rateConditions("ควรฝาก 1 ล้านบาท ไม่ขาด")).toBe("");
    expect(rateConditions("ขั้นต่ำ 1 แสน ไม่เกิน 1.5 ล้าน ควรฝากไม่เกิน 1 ล้าน (หมายเหตุ)")).toBe("ขั้นต่ำ 1 แสน ไม่เกิน 1.5 ล้าน");
  });
  it("reads Thai amounts", () => {
    expect(thaiAmount("5", "แสน")).toBe(500_000);
    expect(thaiAmount("1.5", "ล้าน")).toBe(1_500_000);
    expect(thaiAmount("20,000")).toBe(20_000);
  });
});
