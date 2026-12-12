import { describe, expect, it } from "vitest";
import { bestRate, parseRateTiers, rateAt, tierRange } from "./rate-tiers";

const WHOLE = `0.50% - 1.35%* ขึ้นกับยอดเงินฝาก
<= 1,000,000 บาท : 1.35%
> 1,000,000 : 0.50%
*0.50% คืออัตราดอกเบี้ยสูงสุดของผลิตภัณฑ์ สำหรับยอดเงินฝาก มากกว่า 1,000,000 บาท โดยจะได้รับดอกเบี้ยอัตรานี้สำหรับยอดเงินฝากทั้งหมด`;

describe("rate tiers", () => {
  it("whole balance: the tier the balance falls in", () => {
    const t = parseRateTiers(WHOLE)!;
    expect(t.mode).toBe("whole");
    expect(t.tiers).toHaveLength(2);
    expect(rateAt(0.0135, t, 500_000)).toBeCloseTo(0.0135);
    expect(rateAt(0.0135, t, 1_000_000)).toBeCloseTo(0.0135);
    expect(rateAt(0.0135, t, 1_000_001)).toBeCloseTo(0.005); // whole balance drops to 0.50%
    expect(tierRange(t)).toEqual([0.005, 0.0135]);
  });
  it("the · separated conditions column works too", () => {
    const t = parseRateTiers("3.00% - 3.25%* ขึ้นกับยอดเงินฝาก · 100,000 - 999,999 บาท : 3.00% รับดอกเบี้ยเมื่อครบกำหนด · 1,000,000 - 2,999,999 บาท : 3.00% รับดอกเบี้ยทุกเดือน · >=3,000,000 บาท : 3.25% รับดอกเบี้ยทุกเดือน · *3.25% … สำหรับยอดเงินฝากทั้งหมด")!;
    expect(t.tiers.map((x) => x.rate)).toEqual([0.03, 0.03, 0.0325]);
    expect(rateAt(0.0325, t, 3_000_000)).toBeCloseTo(0.0325);
    expect(rateAt(0.0325, t, 2_000_000)).toBeCloseTo(0.03);
  });
  it("progressive: each slice at its own rate", () => {
    const t = parseRateTiers(`1.20% - 2.00%* ขึ้นกับยอดเงินฝาก
<= 50,000 บาท : 2.00%
> 50,000 บาท : 1.20% (เฉลี่ย 2.00% - 1.60%)
*2.00% คืออัตราดอกเบี้ยเฉลี่ยสูงสุดของผลิตภัณฑ์ ที่ยอดเงินฝากไม่เกิน 50,000 บาท โดยคำนวณดอกเบี้ยแบบอัตราก้าวหน้า`)!;
    expect(t.mode).toBe("progressive");
    expect(rateAt(0.02, t, 50_000)).toBeCloseTo(0.02);
    expect(rateAt(0.02, t, 100_000)).toBeCloseTo((50_000 * 0.02 + 50_000 * 0.012) / 100_000); // 1.60%
  });
  it("ranges with open ends and Thai words", () => {
    const t = parseRateTiers(`ขึ้นกับยอดเงินฝาก
ยอดเงินฝากไม่เกิน 100,000 บาท ดอกเบี้ย 1.50%
เงินฝากตั้งแต่ 100,000 - 500,000 บาท ดอกเบี้ย 1.00%`)!;
    expect(rateAt(0.015, t, 80_000)).toBeCloseTo(0.015);
    expect(rateAt(0.015, t, 300_000)).toBeCloseTo(0.01);
  });
  it("no tiers: the headline rate", () => {
    expect(parseRateTiers("ฝากขั้นต่ำ 1 บาท")).toBeNull();
    expect(rateAt(0.0125, null, 1_000_000)).toBe(0.0125);
  });
});

describe("rate tier formats from the export", () => {
  it("first block only, 'ขึ้นไป', ranges with บาท, limits-only lists, lost ≤/≥", () => {
    const bonus = parseRateTiers(`อัตราดอกเบี้ยปกติ
0.25% - 1.20% ขึ้นกับยอดเงินฝาก
เงินฝากคงเหลือ <100,000 บาท : 0.25%
100,000 - <3,000,000 บาท : 1.05%
500,000,000 บาทขึ้นไป : 0.25%
'อัตราดอกเบี้ยรวมโบนัส (1)
0.45% - 1.40% ขึ้นกับยอดเงินฝาก
เงินฝากคงเหลือ <100,000 บาท : 0.45%`)!;
    expect(bonus.tiers.map((t) => t.rate)).toEqual([0.0025, 0.0105, 0.0025]);
    expect(rateAt(0.0025, bonus, 1_000_000)).toBeCloseTo(0.0105);

    const ranged = parseRateTiers(`ขึ้นกับยอดเงินฝาก
<=1,000,000 บาท : 1.45% ทั้งจำนวน
>1,000,000 บาท - <=10,000,000 : 0.80% ทั้งจำนวน
>10,000,000 บาท : 0.30% ทั้งจำนวน`)!;
    expect(rateAt(0.003, ranged, 5_000_000)).toBeCloseTo(0.008);

    const limits = parseRateTiers(`0.25% - 1.10% ขึ้นกับยอดเงินฝาก
<= 100,000 บาท : 1.10%
<= 2,000,000 บาท 0.90%
<= 50,000,000 บาท : 0.50%
> 50,000,000 บาท : 0.25%`)!;
    expect(rateAt(0.0025, limits, 1_000_000)).toBeCloseTo(0.009);
    expect(rateAt(0.0025, limits, 10_000_000)).toBeCloseTo(0.005);

    const lost = parseRateTiers(`0.25% - 0.50%* ขึ้นกับยอดเงินฝาก
< 100,000 บาท : 0.50%
? 100,000 บาท : 0.25%`)!;
    expect(rateAt(0.0025, lost, 100_000)).toBeCloseTo(0.0025);
    expect(rateAt(0.0025, lost, 99_999)).toBeCloseTo(0.005);
  });
});

describe("rate tiers: words between amounts", () => {
  it("'ตั้งแต่ … แต่ไม่เกิน …' and a rate without ':'", () => {
    const t = parseRateTiers(`0.25% - 1.00%* ขึ้นกับยอดเงินฝาก
<= 100,000 บาท : 0.25%
ตั้งแต่ 100,000 บาทแต่ไม่เกิน 5,000,000 บาท : 0.75%
ยอดเงินฝากที่เกิน 5,000,000 บาท ขึ้นไป 0.25%
*0.75% คืออัตราดอกเบี้ยเฉลี่ยสูงสุดของผลิตภัณฑ์ ที่ยอดเงินฝากไม่เกิน 5,000,000 บาท โดยคำนวณดอกเบี้ยแบบอัตราก้าวหน้า`)!;
    expect(t.mode).toBe("progressive");
    expect(t.tiers.map((x) => x.rate)).toEqual([0.0025, 0.0075, 0.0025]);
    expect(rateAt(0.0075, t, 1_000_000)).toBeCloseTo((100_000 * 0.0025 + 900_000 * 0.0075) / 1_000_000);
  });
});

describe("bestRate", () => {
  it("whole: top tier · progressive: the best average", () => {
    const whole = parseRateTiers(`ขึ้นกับยอดเงินฝาก\n<= 1,000,000 บาท : 1.35%\n> 1,000,000 : 0.50%\nสำหรับยอดเงินฝากทั้งหมด`)!;
    expect(bestRate(0.005, whole)).toBeCloseTo(0.0135);
    const prog = parseRateTiers(`ขึ้นกับยอดเงินฝาก\n<= 30,000 บาท : 0.40%\n>30,000 - 1,000,000 บาท : 0.90% (เฉลี่ย 0.40% - 0.88%)\n> 1,000,000 : 0.20% (เฉลี่ย 0.88% - 0.20%)`)!;
    expect(bestRate(0, prog)).toBeCloseTo((30_000 * 0.004 + 970_000 * 0.009) / 1_000_000, 4); // ≈ 0.885% at 1,000,000
  });
});

describe("rate tiers in words", () => {
  it("ล้าน / แสน amounts, bullets, 'มากกว่า … ถึง …', a lost ≤, bonus block skipped", () => {
    const t = parseRateTiers(`0.10% - 1.65% ** ขึ้นกับเงื่อนไข
อัตราดอกเบี้ยปกติ ลูกค้าทั่วไป ยอดเงินฝาก
• ? 1 ล้านบาท ได้รับดอกเบี้ย 0.10%
• มากกว่า 1 ล้านบาท ถึง 5 ล้านบาท ได้รับดอกเบี้ย 1.00%
• มากกว่า 5 ล้านบาท ถึง 30 ล้านบาท ได้รับดอกเบี้ย 1.30%
• ส่วนที่มากกว่า 30 ล้านบาทขึ้นไป ได้รับดอกเบี้ย 0.50%
อัตราดอกเบี้ยโบนัสพิเศษ
'- สําหรับลูกค้าที่ลงทุนในกองทุนรวม … รับอัตราดอกเบี้ยโบนัสพิเศษเพิ่มอีก 0.35% ต่อปี`)!;
    expect(t.tiers.map((x) => [x.min, x.max, x.rate])).toEqual([[0, 1_000_000, 0.001], [1_000_000, 5_000_000, 0.01], [5_000_000, 30_000_000, 0.013], [30_000_000, null, 0.005]]);
    expect(rateAt(0.028, t, 500_000)).toBeCloseTo(0.001);
  });
  it("the stated method wins: 'คิดแบบอัตราก้าวหน้า' is stepped even if a tier says 'ทั้งหมด'", () => {
    const t = parseRateTiers(`0.40% - 1.60%* ขึ้นกับยอดเงินฝาก
<= 500,000 บาท : 1.60% (สำหรับยอดเงินฝากทั้งหมด)
> 500,000 บาท : 0.40% (เฉลี่ย 1.60% - 0.40%) (ยอดเงิน 500,000 บาทจะได้รับดอกเบี้ย 1.60% และยอดเงินส่วนที่เกิน 500,000 บาท จะได้รับดอกเบี้ย 0.40%)
อัตราดอกเบี้ยขั้นบันไดตามยอดเงินฝาก คิดแบบอัตราก้าวหน้า`)!;
    expect(t.mode).toBe("progressive");
    expect(rateAt(0.016, t, 1_000_000)).toBeCloseTo(0.01); // 500k × 1.6% + 500k × 0.4%
  });
});

describe("rate tiers: compound Thai amounts", () => {
  it("'1 ล้าน 9 แสน' is 1,900,000", () => {
    const t = parseRateTiers(`วงเงินฝากไม่เกิน 900,000 บาท 0.60%
วงเงินฝากส่วนที่เกิน 9 แสนบาท ถึง 1 ล้านบาท 5.55% (เฉลี่ย 0.60%% - 1.10%)
วงเงินฝากส่วนที่เกิน 1 ล้านบาท ถึง 1 ล้าน 9 แสนบาท 0.60% (เฉลี่ย 1.10% - 0.86%)
วงเงินฝากส่วนที่เกิน 1 ล้าน 9 แสนบาท ถึง 2 ล้านบาท 5.55% (เฉลี่ย 0.86% - 1.10%)
อัตราดอกเบี้ยขั้นบันไดตามยอดเงินฝาก คิดแบบอัตราก้าวหน้า`)!;
    expect(t.mode).toBe("progressive");
    expect(t.tiers.map((x) => [x.min, x.max])).toEqual([[0, 900_000], [900_000, 1_000_000], [1_000_000, 1_900_000], [1_900_000, 2_000_000]]);
    expect(rateAt(0.0555, t, 1_000_000)).toBeCloseTo(0.011); // the bank's own "เฉลี่ย 1.10%"
    expect(bestRate(0.0555, t)).toBeCloseTo(0.011, 3);
  });
});

describe("rate tiers: whole by total ('คิดแบบยอดรวม')", () => {
  it("'ขั้นบันได … คิดแบบยอดรวม' is whole balance", () => {
    const t = parseRateTiers(`อัตราดอกเบี้ยต่ำสุดและสูงสุด 0.30% - 1.45% ขึ้นกับยอดเงินฝาก ดังนี้
<=1,000,000 บาท : 1.45% ทั้งจำนวน
>1,000,000 บาท - <=10,000,000 : 0.80% ทั้งจำนวน
>10,000,000 บาท : 0.30% ทั้งจำนวน
อัตราดอกเบี้ยขั้นบันไดตามยอดเงินฝาก คิดแบบยอดรวม`)!;
    expect(t.mode).toBe("whole");
    expect(rateAt(0.0145, t, 2_000_000)).toBeCloseTo(0.008);
  });
});
