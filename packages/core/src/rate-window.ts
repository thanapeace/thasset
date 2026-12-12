/**
 * When a deposit product stops taking new accounts, read from the bank's own wording
 * (BOT comparison export: conditions and details). Thai banks write it as a range after an
 * opening phrase ("เปิดพ็อกเก็ตได้ตั้งแต่ 19 มิ.ย. 2569 - 31 ก.ค. 2569") or as a deadline
 * ("รับเปิดบัญชีถึงวันที่ 31 ธันวาคม 2569"). Rate periods ("วันที่ 1 ต.ค. 69 - 22 ก.พ. 70
 * ได้รับอัตราดอกเบี้ย …") are not opening windows and are ignored, as are open-ended starts
 * ("ตั้งแต่ 1 พ.ค. 2568 เป็นต้นไป").
 */

const MONTHS: [RegExp, number][] = [
  [/^(ม\.?ค\.?|มกรา(คม)?|jan(uary)?)$/i, 1], [/^(ก\.?พ\.?|กุมภา(พันธ์)?|feb(ruary)?)$/i, 2],
  [/^(มี\.?ค\.?|มีนา(คม)?|mar(ch)?)$/i, 3], [/^(เม\.?ย\.?|เมษา(ยน)?|apr(il)?)$/i, 4],
  [/^(พ\.?ค\.?|พฤษภา(คม)?|may)$/i, 5], [/^(มิ\.?ย\.?|มิถุนา(ยน)?|jun(e)?)$/i, 6],
  [/^(ก\.?ค\.?|กรกฎา(คม)?|jul(y)?)$/i, 7], [/^(ส\.?ค\.?|สิงหา(คม)?|aug(ust)?)$/i, 8],
  [/^(ก\.?ย\.?|กันยา(ยน)?|sep(t(ember)?)?)$/i, 9], [/^(ต\.?ค\.?|ตุลา(คม)?|oct(ober)?)$/i, 10],
  [/^(พ\.?ย\.?|พฤศจิกา(ยน)?|nov(ember)?)$/i, 11], [/^(ธ\.?ค\.?|ธันวา(คม)?|dec(ember)?)$/i, 12],
];
const MONTH = "(?:ม\\.?ค\\.?|ก\\.?พ\\.?|มี\\.?ค\\.?|เม\\.?ย\\.?|พ\\.?ค\\.?|มิ\\.?ย\\.?|ก\\.?ค\\.?|ส\\.?ค\\.?|ก\\.?ย\\.?|ต\\.?ค\\.?|พ\\.?ย\\.?|ธ\\.?ค\\.?|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)";
/** day, month, year (BE 25xx / BE 2-digit / CE 20xx) */
const DATE = `(\\d{1,2})\\s*(${MONTH})\\s*(\\d{4}|\\d{2})`;
/** start of a range: "19 มิ.ย. 2569", "1 พฤษภาคม" or just "8" in "8 - 25 กรกฎาคม 2568" */
const RANGE_START = `\\d{1,2}(?:\\s*${MONTH}(?:\\s*(?:\\d{4}|\\d{2}))?)?`;

/** words that put a date range or deadline about opening an account (not about the rate) */
const OPENING = /(เปิด\s*(บัญชี|พ็อกเก็ต|พ๊อกเก็ต|พอคเก็ต|pocket|ได้)|รับเปิด|ระยะเวลา\s*(การ)?\s*(รับ|โครงการ|เสนอ|ฝาก)|รับฝาก|ฝากได้|สมัคร|โครงการ|แคมเปญ|campaign|promotion|โปรโมชั่น)/i;
const RATE_PERIOD = /(ได้รับ\s*อัตรา|อัตราดอกเบี้ย)/;

function iso(day: string, month: string, year: string): string | null {
  const m = MONTHS.find(([re]) => re.test(month.replace(/\s/g, "")))?.[1];
  let y = Number(year);
  if (!m || !Number.isFinite(y)) return null;
  if (year.length === 2) y = 2500 + y - 543; // Thai short year: 69 → 2569 BE → 2026
  else if (y > 2400) y -= 543;
  const d = Number(day);
  if (d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** The last day new accounts can be opened, as YYYY-MM-DD, or null when the text gives none. */
export function openingDeadline(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = text.replace(/\s+/g, " ");
  const ends: string[] = [];

  // ranges: "<opening words> … D1 - D2"
  const range = new RegExp(`(${RANGE_START})\\s*(?:น\\.)?\\s*(?:เวลา\\s*[\\d.:]+\\s*น\\.?\\s*)?(?:-|–|ถึง|จนถึง)\\s*(?:วันที่\\s*)?${DATE}`, "g");
  for (const m of s.matchAll(range)) {
    const before = s.slice(Math.max(0, m.index - 80), m.index);
    const clause = before.split(/[;·•]|\s-\s|\d\.\s/).at(-1) ?? before;
    if (!OPENING.test(clause) || RATE_PERIOD.test(clause)) continue;
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (/^\s*(?:เวลา\s*[\d.:]+\s*น\.?\s*)?(ได้รับ|อัตรา)/.test(after)) continue; // "… - 30 ก.ย. 69 ได้รับอัตรา…"
    const end = iso(m[2]!, m[3]!, m[4]!);
    if (end) ends.push(end);
  }

  // deadlines: "<opening words> … ภายใน / ถึง / สิ้นสุด / หมดเขต (วันที่) D"
  const deadline = new RegExp(`(?:ภายใน|ถึง|สิ้นสุด|หมดเขต|ไม่เกิน)\\s*(?:วันที่\\s*)?${DATE}`, "g");
  for (const m of s.matchAll(deadline)) {
    const before = s.slice(Math.max(0, m.index - 60), m.index);
    const clause = before.split(/[;·•]|\s-\s|\d\.\s/).at(-1) ?? before;
    if (!OPENING.test(clause) || RATE_PERIOD.test(clause)) continue;
    const end = iso(m[1]!, m[2]!, m[3]!);
    if (end) ends.push(end);
  }

  return ends.length ? ends.sort().at(-1)! : null;
}
