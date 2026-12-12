import { describe, expect, it } from "vitest";
import { openingDeadline } from "./rate-window";

describe("openingDeadline", () => {
  it("reads an opening range with Thai short months", () => {
    expect(openingDeadline("สามารถเปิดพ็อกเก็ต “CLICX Save Max 4%” ผ่านแอปพลิเคชัน CLICX ได้ตั้งแต่ 19 มิ.ย. 2569 - 31 ก.ค. 2569 จนกว่าจะครบตามจำนวนสิทธิ์"))
      .toBe("2026-07-31");
  });
  it("skips times inside the range", () => {
    expect(openingDeadline("เปิดพ็อกเก็ต ได้ตั้งแต่ 17 ส.ค. 2569 เวลา 09.00 น. - 30 ก.ย. 2569 เวลา 23:59 น.")).toBe("2026-09-30");
  });
  it("reads a range whose start is only a day", () => {
    expect(openingDeadline("- เปิดบัญชีและรับฝากเพิ่มเดิมตั้งแต่วันที่ 8 - 25 กรกฎาคม 2568 ; วิธีคิดอัตราดอกเบี้ย")).toBe("2025-07-25");
  });
  it("reads a deadline phrase and a 2-digit Buddhist year", () => {
    expect(openingDeadline("รับเปิดบัญชีถึงวันที่ 31 ธ.ค. 69")).toBe("2026-12-31");
  });
  it("ignores rate periods", () => {
    expect(openingDeadline("อัตราดอกเบี้ยเงินฝาก ดังนี้ · วันที่ 10 เมษายน 2569 หรือวันที่เปิดบัญชี - วันที่ 30 กันยายน 2569 ได้รับอัตราดอกเบี้ย 0.65% ต่อปี · วันที่ 1 ตุลาคม 2569 - 22 กุมภาพันธ์ 2570 ได้รับอัตราดอกเบี้ย 1.85% ต่อปี")).toBeNull();
  });
  it("ignores open-ended starts and relative windows", () => {
    expect(openingDeadline("4. ระยะเวลารับฝาก ตั้งแต่วันที่ 1 พ.ค.2568 เป็นต้นไปหรือจนกว่าจะมีการเปลี่ยนแปลง")).toBeNull();
    expect(openingDeadline("จำนวนเงินเปิดบัญชีขั้นต่ำ 500 บาท และต้องฝากเงินภายใน 30 วัน นับตั้งแต่วันที่เปิดบัญชี")).toBeNull();
    expect(openingDeadline(null)).toBeNull();
  });
});
