import { type RateTable, type TableRate, thaiAmount } from "./rate-table";

/**
 * Providers named in the BOT product comparison export ("เปรียบเทียบผลิตภัณฑ์เงินฝาก", downloaded
 * from app.bot.or.th by a person) that don't match an institution's Thai name as written, plus
 * ones that aren't in the default list. `code` is the institution code to match or create.
 */
export const KNOWN_PROVIDERS: Record<string, { code: string; nameTh: string; nameEn: string; kind: "commercial" | "specialized" | "digital" | "foreign" | "other" }> = {
  "คลิกซ์": { code: "CLICX", nameTh: "คลิกซ์", nameEn: "ClicX", kind: "digital" },
  "ทหารไทยธนชาต": { code: "TTB", nameTh: "ทีทีบี", nameEn: "ttb", kind: "commercial" },
  "อิสลาม": { code: "IBANK", nameTh: "อิสลามแห่งประเทศไทย", nameEn: "ibank", kind: "specialized" },
  "ธพว.": { code: "SMEB", nameTh: "ธพว. (SME D Bank)", nameEn: "SME D Bank", kind: "specialized" },
  "ธสน.": { code: "EXIM", nameTh: "ธสน. (EXIM)", nameEn: "EXIM Thailand", kind: "specialized" },
  "อินเดียนโอเวอร์ซีส์": { code: "IOB", nameTh: "อินเดียนโอเวอร์ซีส์", nameEn: "Indian Overseas Bank", kind: "foreign" },
  "โอเวอร์ซี-ไชนีสแบงกิ้งคอร์ปอเรชั่น": { code: "OCBC", nameTh: "โอเวอร์ซี-ไชนีสแบงกิ้งคอร์ปอเรชั่น", nameEn: "OCBC", kind: "foreign" },
  "อาร์ เอช บี": { code: "RHB", nameTh: "อาร์ เอช บี", nameEn: "RHB Bank", kind: "foreign" },
  "ซูมิโตโม มิตซุย แบงกิ้ง คอร์ปอเรชั่น": { code: "SMBC", nameTh: "ซูมิโตโม มิตซุย แบงกิ้ง คอร์ปอเรชั่น", nameEn: "SMBC", kind: "foreign" },
  "บง. แอ็ดวานซ์": { code: "ADVANCE", nameTh: "บง. แอ็ดวานซ์", nameEn: "Advance Finance", kind: "other" },
  "บง. ศรีสวัสดิ์": { code: "SAWADFIN", nameTh: "บง. ศรีสวัสดิ์", nameEn: "Srisawad Finance", kind: "other" },
  "บค. เวิลด์": { code: "WORLD", nameTh: "บค. เวิลด์", nameEn: "World", kind: "other" },
  "บค. แคปปิตอล ลิ้งค์": { code: "CAPLINK", nameTh: "บค. แคปปิตอล ลิ้งค์", nameEn: "Capital Link", kind: "other" },
  "บค. เอสเบ": { code: "SBEY", nameTh: "บค. เอสเบ", nameEn: "SBEY", kind: "other" },
};

/** Products a bank runs under its own brand: listed under the bank, filed under the brand. */
const BRANDS: { provider: string; product: RegExp; institution: string }[] = [
  { provider: "กรุงศรีอยุธยา", product: /^kept\b/i, institution: "Kept by Krungsri" },
];

const LABEL = {
  provider: /^ผู้ให้บริการ$/,
  product: /^ผลิตภัณฑ์$/,
  rate: /^อัตราดอกเบี้ยต่อปี$/,
  tiers: /^อัตราดอกเบี้ย\s*ตามเงื่อนไข$/,
  method: /^วิธีคิดอัตราดอกเบี้ย$/,
  taxFree: /^ดอกเบี้ยปลอดภาษี$/,
  payout: /^ระยะเวลาจ่ายดอกเบี้ย$/,
  term: /^ระยะเวลาฝากที่กำหนด$/,
  min: /^จำนวนเงินเปิดบัญชีขั้นต่ำ$/,
  max: /^จำนวนเงินฝากสูงสุด$/,
  url: /^Website ผลิตภัณฑ์/,
  requires: /^ต้องซื้อ\s*\/\s*ใช้ผลิตภัณฑ์อื่น/,
} as const;
type Label = keyof typeof LABEL;

const THAI_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "ข้อมูล ณ วันที่ 12 ธ.ค. 2569" → "2026-12-12" */
export function thaiDate(s: string): string | null {
  const m = s.match(/(\d{1,2})\s*([ก-๙.]+)\s*(\d{4})/);
  if (!m) return null;
  const month = THAI_MONTH.indexOf(m[2]!.replace(/\s/g, "")) + 1;
  if (!month) return null;
  const year = Number(m[3]) > 2400 ? Number(m[3]) - 543 : Number(m[3]);
  return `${year}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}

/** Is this grid the BOT product comparison export (one product per column)? */
export const isBotProductTable = (grid: string[][]) => grid.some((r) => LABEL.provider.test((r[0] ?? "").trim()));

const pct = (s: string) => [...s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]) / 100);
const CURRENCY = /\b(USD|CNY|EUR|JPY|GBP|AUD|SGD|HKD|CHF|NZD|CAD)\b|เงินตราต่างประเทศ/;
const DIGITAL = /kept|digital|ดิจิทัล|e-?sav|e-?saving|online|ออนไลน์|แอป|app|mobile|dime|be ?wealth|บียู|you|pocket|พ็อกเก็ต|e-?tax|my savings/i;
const plain = (s: string) => s.replace(/\t/g, " ").replace(/[  ]+/g, " ").trim();

/** "1,000 บาท" → 1000; null for "ไม่กำหนด" or per-month amounts ("…/เดือน" go to the conditions) */
function amount(s: string): number | null {
  if (!s || /ไม่กำหนด|\/\s*เดือน/.test(s)) return null;
  const m = s.match(/([\d][\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?/);
  return m ? thaiAmount(m[1]!, m[2]) : null;
}

/** "24 เดือน" → 24, "1 ปี" → 12; ranges and day terms → null (kept in the conditions) */
function months(s: string): number | null {
  const first = s.split("\n")[0]!.trim();
  if (/-|–|วัน/.test(first)) return null;
  const m = first.match(/^(\d+(?:\.\d+)?)\s*(เดือน|ปี)/);
  return m ? Math.round(Number(m[1]) * (m[2] === "ปี" ? 12 : 1)) : null;
}

const AM = String.raw`([\d][\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?\s*บาท`;
const NUM = String.raw`([\d][\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?`;
const amt = (m: RegExpMatchArray, i: number) => (m[i] ? thaiAmount(m[i]!, m[i + 1]) : null);

/**
 * The tier line that gives `top`, e.g. "ยอดเงินฝาก 20,000 บาทแรก ดอกเบี้ย 4%",
 * "ส่วนที่เกิน 9 แสนบาท ถึง 1 ล้านบาท 5.55%", "100,000 - 999,999 บาท : 3.00%",
 * "ไม่เกิน 10,000 บาท : 3.00%", "3,000,000 บาทขึ้นไป 3.25%". Summary lines ("0.20% - 3.00%") are ignored.
 * Returns the balance range of that tier, or null when no line explains the top rate.
 */
export function topTier(tiers: string, top: number): { min: number | null; max: number | null } | null {
  const lines = tiers.split("\n").filter((l) => {
    const ps = pct(l);
    if (!ps.some((p) => Math.abs(p - top) < 1e-9)) return false;
    // "0.20% - 3.00%* ขึ้นกับยอดเงินฝาก" is a summary; "70,001 - 100,000 บาท : 1.75% (เฉลี่ย 0.25% - 1.75%)" is a tier
    const range = l.search(/\d%\s*\*?\s*[-–]\s*\d/);
    const baht = l.indexOf("บาท");
    return range < 0 || (baht >= 0 && baht < range);
  });
  for (const line of lines) {
    let m = line.match(new RegExp(`${AM}\\s*แรก`));
    if (m) return { min: null, max: amt(m, 1) };
    m = line.match(new RegExp(`เกิน\\s*${AM}.*?(?:ถึง|[-–]|ไม่เกิน)\\s*${AM}`));
    if (m) return { min: amt(m, 1), max: amt(m, 3) };
    m = line.match(new RegExp(`${NUM}\\s*[-–]\\s*${AM}`));
    if (m) return { min: amt(m, 1), max: amt(m, 3) };
    m = line.match(new RegExp(`ไม่เกิน\\s*${AM}`));
    if (m) return { min: null, max: amt(m, 1) };
    m = line.match(new RegExp(`(?:ตั้งแต่|เกิน)\\s*${AM}`)) ?? line.match(new RegExp(`${AM}\\s*ขึ้นไป`));
    if (m) return { min: amt(m, 1), max: null };
  }
  return null;
}

/** "เงินฝากประจำ 24 เดือน" → 24 */
const nameMonths = (name: string) => {
  const m = name.match(/(\d+(?:\.\d+)?)\s*(เดือน|ปี)/);
  return m ? Math.round(Number(m[1]) * (m[2] === "ปี" ? 12 : 1)) : null;
};

const clip = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Parse the BOT deposit product comparison export: column A holds the field names
 * (ผู้ให้บริการ, ผลิตภัณฑ์, อัตราดอกเบี้ยต่อปี …) and every other column is one product.
 * Baht deposit products only: foreign-currency accounts, current accounts and lottery bonds
 * (สลาก) are skipped. A tiered rate keeps the top rate, with the tiers in the conditions and the
 * top tier's balance range as min / max deposit.
 */
/**
 * All fields of one product column, grouped under the export's section rows (a section row
 * repeats its name in every column: ดอกเบี้ย, เงื่อนไขการเปิดบัญชี, ค่าธรรมเนียม …). Empty fields are left out.
 */
function productDetails(grid: string[][], col: number, top: number) {
  const sections: { title: string; items: { label: string; value: string }[] }[] = [];
  let current: (typeof sections)[number] | null = null;
  for (let i = top; i < grid.length; i++) {
    const label = plain((grid[i]![0] ?? "").replace(/\s*\n\s*/g, " "));
    const raw = (grid[i]![col] ?? "").replace(/\t+/g, " ").replace(/[ \u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    if (!label || /^หมายเหตุ/.test(label)) continue;
    if (raw === label) {
      current = { title: label, items: [] };
      sections.push(current);
      continue;
    }
    if (!raw || LABEL.provider.test(label) || LABEL.product.test(label)) continue;
    if (!current) {
      current = { title: "", items: [] };
      sections.push(current);
    }
    current.items.push({ label, value: clip(raw, 2000) });
  }
  return sections.filter((s) => s.items.length);
}

export function parseBotProductTable(grid: string[][]): RateTable {
  const row: Partial<Record<Label, string[]>> = {};
  for (const r of grid) {
    const label = (r[0] ?? "").trim();
    for (const key of Object.keys(LABEL) as Label[]) if (!row[key] && LABEL[key].test(label)) row[key] = r;
  }
  const asOf = grid.map((r) => r[0] ?? "").find((c) => /ข้อมูล ณ วันที่/.test(c));
  const get = (k: Label, col: number) => (row[k]?.[col] ?? "").trim();
  const width = Math.max(...grid.map((r) => r.length));

  const rates: TableRate[] = [];
  const skipped: RateTable["skipped"] = [];
  for (let col = 1; col < width; col++) {
    const provider = plain(get("provider", col));
    const productCell = get("product", col);
    if (!provider && !productCell) continue;
    const [category = "", ...rest] = productCell.split("\n").map(plain);
    const name = rest.join(" ") || category;
    const institution = BRANDS.find((b) => b.provider === provider && b.product.test(name))?.institution ?? provider;
    const line = col + 1;
    if (!name) {
      skipped.push({ line, reason: "no_product" });
      continue;
    }
    if (CURRENCY.test(name)) {
      skipped.push({ line, reason: "foreign_currency" });
      continue;
    }
    if (/สลาก|กระแสรายวัน/.test(category)) {
      skipped.push({ line, reason: "not_deposit" });
      continue;
    }
    const rateList = pct(get("rate", col));
    const top = rateList.length ? Math.max(...rateList) : 0;
    const low = rateList.length ? Math.min(...rateList) : 0;
    if (!(top > 0 && top < 1)) {
      skipped.push({ line, reason: "no_rate" });
      continue;
    }

    const taxFree = get("taxFree", col) === "ปลอดภาษี";
    const fixed = /ประจำ|บัตรเงินฝาก/.test(category) && !/เผื่อเรียก/.test(category);
    const productType: TableRate["productType"] = taxFree
      ? "tax_free"
      : fixed
        ? /พิเศษ|โครงการ|special/i.test(name) ? "special_fixed" : "fixed"
        : DIGITAL.test(name) ? "digital_savings" : "savings";

    const termText = get("term", col);
    const tiers = get("tiers", col);
    const tiered = rateList.length > 1 && top !== low;
    // a range with no tier explaining the top rate: the top is a ceiling, so use the base rate
    const tier = tiered ? topTier(tiers, top) : null;
    const rate = tiered && !tier ? low : top;
    const minDeposit = tier?.min ?? amount(get("min", col));
    const maxDeposit = tier?.max ?? amount(get("max", col));
    const monthly = [get("min", col), get("max", col)].filter((s) => /\/\s*เดือน/.test(s));

    const conditions = [
      tiered && !tier ? `${(low * 100).toFixed(2)}%–${(top * 100).toFixed(2)}% ขึ้นกับเงื่อนไข` : null,
      tiered && tiers ? tiers.split("\n").map(plain).filter(Boolean).join(" · ") : null,
      tiered ? plain(get("method", col)) : null,
      monthly.length ? `ฝาก ${monthly.join(" – ")}` : null,
      termText && months(termText) === null && !/ไม่กำหนด/.test(termText) ? `ระยะเวลา ${plain(termText.split("\n")[0]!)}` : null,
      get("payout", col) ? `จ่ายดอกเบี้ย: ${plain(get("payout", col))}` : null,
    ].filter(Boolean).join(" · ");

    const url = get("url", col);
    const requires = plain(get("requires", col).replace(/\s*\n\s*[-–•]?\s*/g, " ").replace(/^[-–•\s]+/, ""));
    rates.push({
      institution, product: name, productType,
      termMonths: fixed || taxFree ? months(termText) ?? nameMonths(name) : null,
      rate: Number(rate.toFixed(6)),
      minDeposit, maxDeposit,
      conditions: conditions ? clip(conditions) : null,
      details: productDetails(grid, col, grid.findIndex((r) => LABEL.provider.test((r[0] ?? "").trim()))),
      requires: requires && !/^(ไม่ต้อง|ไม่มี|ไม่กำหนด|-)$/.test(requires) ? clip(requires) : null,
      sourceUrl: url ? (/^https?:\/\//i.test(url) ? url : `https://${url}`) : null,
      line,
    });
  }
  // the same product listed more than once (other promotions / eligibility): keep the best one
  const best = new Map<string, TableRate>();
  for (const r of rates) {
    const key = `${r.institution}|${r.product}|${r.termMonths ?? ""}`;
    const prev = best.get(key);
    if (!prev || r.rate > prev.rate) best.set(key, r);
  }
  return { rates: [...best.values()], skipped, asOf: asOf ? thaiDate(asOf) : null };
}
