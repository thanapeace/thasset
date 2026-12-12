import { defineMessages } from "@/i18n";

export const fundDetailMessages = defineMessages({
  th: {
    close: "ปิด", notFound: "ไม่พบกองทุนนี้", classes: "ชนิดหน่วยลงทุน",
    risk: "ระดับความเสี่ยง (1 ต่ำ – 8 สูง)",
    returns: "ผลการดำเนินงาน", period: "ช่วงเวลา", fund: "ผลตอบแทน", volatility: "ความผันผวน", benchmarkVolatility: "ผันผวนตัวชี้วัด",
    returnsNote: "ช่วงตั้งแต่ 1 ปีขึ้นไปเป็นผลตอบแทนต่อปี",
    periods: {
      "3 months": "3 เดือน", "6 months": "6 เดือน", "year to date": "ตั้งแต่ต้นปี", "1 year": "1 ปี",
      "3 years": "3 ปี", "5 years": "5 ปี", "10 years": "10 ปี", "inception date": "ตั้งแต่จัดตั้ง",
    },
    fees: "ค่าธรรมเนียม (ต่อปีของ NAV · เก็บจริง)", feeMax: (v: string) => `สูงสุด ${v}`,
    allocation: "สัดส่วนสินทรัพย์", top: "ลงทุนมากที่สุด 5 อันดับ",
    dividends: "ปันผลที่จ่าย", perUnit: (v: string) => `${v} บาท/หน่วย`,
    about: "ข้อมูลกองทุน",
    navLag: { "T+1": "กองทุนไทย ประกาศ NAV ของแต่ละวันในวันทำการถัดไป", "T+2": "ลงทุนต่างประเทศ ประกาศ NAV ของแต่ละวันหลังจากนั้น 2 วันทำการ ราคาที่เห็นจึงช้ากว่ากองทุนไทย 1 วัน" },
    info: {
      navLag: "รอบประกาศ NAV", policy: "นโยบาย", style: "กลยุทธ์", feeder: "กองทุนหลัก", fxHedging: "ป้องกันค่าเงิน", taxIncentive: "สิทธิลดหย่อนภาษี",
      retail: "ผู้ลงทุน", inception: "วันจดทะเบียน", benchmark: "ตัวชี้วัด",
    },
    style: { AN: "เชิงรุก (Active)", PN: "เชิงรับ (Passive / ดัชนี)", AM: "เชิงรุก (Active)", PM: "เชิงรับ (Passive)" } as Record<string, string>,
    retail: { R: "ผู้ลงทุนทั่วไป", N: "ผู้ลงทุนรายใหญ่/สถาบัน", A: "ผู้ลงทุนรายใหญ่/สถาบัน" } as Record<string, string>,
    factsheet: "Fund Factsheet (PDF)", prospectus: "หนังสือชี้ชวน",
    factsheetError: (e: string) => `ดึงข้อมูลผลการดำเนินงานไม่ได้: ${e}`,
    source: "ข้อมูลจาก ก.ล.ต.", asOf: (d: string) => `ณ ${d}`,
  },
  en: {
    close: "Close", notFound: "Fund not found", classes: "Share classes",
    risk: "Risk level (1 low – 8 high)",
    returns: "Performance", period: "Period", fund: "Return", volatility: "Volatility", benchmarkVolatility: "Benchmark vol.",
    returnsNote: "Periods of 1 year or more are annualised",
    periods: {
      "3 months": "3 months", "6 months": "6 months", "year to date": "Year to date", "1 year": "1 year",
      "3 years": "3 years", "5 years": "5 years", "10 years": "10 years", "inception date": "Since inception",
    },
    fees: "Fees (% of NAV a year · actually charged)", feeMax: (v: string) => `max ${v}`,
    allocation: "Asset allocation", top: "Top 5 holdings",
    dividends: "Dividends paid", perUnit: (v: string) => `${v} THB/unit`,
    about: "About the fund",
    navLag: { "T+1": "Thai fund: each day's NAV is published the next business day", "T+2": "Invests abroad: each day's NAV is published 2 business days later, so it lags Thai funds by a day" },
    info: {
      navLag: "NAV published", policy: "Policy", style: "Strategy", feeder: "Master fund", fxHedging: "Currency hedging", taxIncentive: "Tax benefit",
      retail: "Investors", inception: "Registered", benchmark: "Benchmark",
    },
    style: { AN: "Active", PN: "Passive / index", AM: "Active", PM: "Passive" } as Record<string, string>,
    retail: { R: "Retail investors", N: "Institutional / high net worth", A: "Institutional / high net worth" } as Record<string, string>,
    factsheet: "Fund Factsheet (PDF)", prospectus: "Prospectus",
    factsheetError: (e: string) => `Couldn't load performance data: ${e}`,
    source: "Data from SEC Thailand", asOf: (d: string) => `as of ${d}`,
  },
});
