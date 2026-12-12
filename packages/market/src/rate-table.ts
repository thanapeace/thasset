import { parseCsv } from "./sheet";

/** A deposit product read from a comparison table (CSV). Rates are fractions (0.03 = 3%). */
export interface TableRate {
  /** institution as written in the table, matched to the institution list by the caller */
  institution: string;
  product: string;
  productType: "savings" | "digital_savings" | "fixed" | "tax_free" | "special_fixed";
  termMonths: number | null;
  rate: number;
  minDeposit: number | null;
  maxDeposit: number | null;
  conditions: string | null;
  /** other product the bank requires alongside (null = none) */
  requires?: string | null;
  /** every field the table lists for the product, in sections */
  details?: { title: string; items: { label: string; value: string }[] }[] | null;
  /** product page, when the table has one */
  sourceUrl?: string | null;
  /** 1-based line (CSV) or column (BOT export) of the row */
  line: number;
}

export type SkipReason = "no_product" | "no_rate" | "many_banks" | "foreign_currency" | "not_deposit";

export interface RateTable {
  rates: TableRate[];
  skipped: { line: number; reason: SkipReason }[];
  /** "data as of" date in the file (ISO), if it says */
  asOf?: string | null;
}

/** Header cells → column. Thai sheet headings first, English alternatives after. */
const COLUMNS = {
  institution: [/สถาบันการเงิน|ธนาคาร|^bank$|institution/i],
  product: [/^บัญชี$|ผลิตภัณฑ์|product|account/i],
  rate: [/อัตราดอกเบี้ยก่อนหักภาษี|^อัตราดอกเบี้ย|gross|^rate/i],
  payout: [/การจ่ายดอกเบี้ย|payout|paid/i],
  note: [/หมายเหตุ|เงื่อนไข|note|condition/i],
  type: [/^ประเภทบัญชี$|^type$/i],
} as const;
type Col = keyof typeof COLUMNS;

function headerMap(row: string[]): Partial<Record<Col, number>> | null {
  const map: Partial<Record<Col, number>> = {};
  row.forEach((cell, i) => {
    const c = cell.trim();
    if (!c) return;
    for (const key of Object.keys(COLUMNS) as Col[]) {
      if (map[key] === undefined && COLUMNS[key].some((re) => re.test(c))) {
        map[key] = i;
        break;
      }
    }
  });
  return map.institution !== undefined && map.product !== undefined && map.rate !== undefined ? map : null;
}

const UNIT: Record<string, number> = { ล้าน: 1_000_000, แสน: 100_000, หมื่น: 10_000, พัน: 1_000 };

/** "5 แสน" → 500000, "1.5 ล้าน" → 1500000, "20,000" → 20000 */
export function thaiAmount(num: string, unit?: string): number {
  return Math.round(Number(num.replace(/,/g, "")) * (unit ? UNIT[unit] ?? 1 : 1));
}
const AMOUNT = String.raw`([\d][\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?`;

/** "3.000%" / "3" → 0.03 (the table is in percent) */
function percent(s: string): number | null {
  const m = s.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const v = Number(m[0]) / 100;
  return v > 0 && v < 1 ? Number(v.toFixed(6)) : null;
}

function termOf(product: string): number | null {
  const y = product.match(/(\d+(?:\.\d+)?)\s*ปี|(\d+(?:\.\d+)?)\s*-?\s*y(?:ea)?r/i);
  if (y) return Math.round(Number(y[1] ?? y[2]) * 12);
  const m = product.match(/(\d+)\s*เดือน|(\d+)\s*-?\s*m(?:on)?th/i);
  return m ? Number(m[1] ?? m[2]) : null;
}

const DIGITAL = /digital|ดิจิทัล|e-?sav|online|ออนไลน์|app|dime|b you|save more|alpha|กระปุก|grow/i;

function typeOf(product: string, explicit: string): TableRate["productType"] {
  const t = `${explicit} ${product}`;
  if (/ปลอดภาษี|tax[- ]?free/i.test(t)) return "tax_free";
  if (/ประจำ|fixed|term/i.test(t)) return /พิเศษ|special/i.test(t) ? "special_fixed" : "fixed";
  return DIGITAL.test(t) ? "digital_savings" : "savings";
}

/**
 * Keep only the rate's own conditions from a note: drop advice ("ควร…" = "you should…") and
 * asides in parentheses, and "แต่…" ("but…") commentary unless it states a limit.
 */
export function rateConditions(note: string): string {
  return note
    .replace(/\([^)]*\)/g, " ")
    .replace(/ควร.*$/s, "")
    .replace(/\s+แต่(?!\s*(?:ไม่เกิน|ไม่ต่ำกว่า|ต้อง)).*$/s, "")
    .replace(/\s+/g, " ")
    .trim();
}

function payoutText(p: string): string | null {
  const s = p.trim();
  if (!s) return null;
  if (/ครบกำหนด/.test(s)) return "รับดอกเบี้ยเมื่อครบกำหนด";
  if (/วันฝาก/.test(s)) return "รับดอกเบี้ยทันทีวันที่ฝาก";
  if (/^ทุก/.test(s)) return `จ่ายดอกเบี้ย${s}`;
  if (/^\d+\s*เดือน$/.test(s)) return `จ่ายดอกเบี้ยทุก ${s}`;
  return `จ่ายดอกเบี้ย: ${s}`;
}

/**
 * Parse a deposit comparison table exported as CSV. Several tables in one file are fine:
 * every row under a header row is read until the next blank or summary row. A product listed
 * twice (rate tiers) becomes one row: the higher rate, with the other tier in the conditions.
 */
export function parseRateTable(csv: string): RateTable {
  return parseRateRows(parseCsv(csv.replace(/^\uFEFF/, "")));
}

/** Same as parseRateTable, from rows already split into cells (e.g. an .xlsx sheet). */
export function parseRateRows(rows: string[][]): RateTable {
  const out: TableRate[] = [];
  const skipped: RateTable["skipped"] = [];
  const byKey = new Map<string, TableRate>();
  let cols: Partial<Record<Col, number>> | null = null;
  const tierNote = new WeakMap<TableRate, string>();

  rows.forEach((row, i) => {
    const line = i + 1;
    const header = headerMap(row);
    if (header) {
      cols = header;
      return;
    }
    if (!cols) return;
    const cell = (c: Col) => (cols![c] === undefined ? "" : (row[cols![c]!] ?? "").trim());
    const institution = cell("institution");
    const rateCell = cell("rate");
    if (!institution && !rateCell) return; // blank, title or summary row
    if (!institution) return;
    if (/[/,]/.test(institution)) return void skipped.push({ line, reason: "many_banks" });
    const product = cell("product");
    if (!product) return void skipped.push({ line, reason: "no_product" });
    const rate = percent(rateCell);
    if (rate === null) return void skipped.push({ line, reason: "no_rate" });

    const note = rateConditions(cell("note"));
    // "ขั้นต่ำ 1 แสน ถึงจะได้…" is the minimum for a better rate, not for the product
    const minM = /ถึงจะได้|จึงจะได้/.test(note) ? null : note.match(new RegExp(`(?:ขั้นต่ำ|ตั้งแต่|min(?:imum)?)\\s*${AMOUNT}`, "i"));
    const maxM = note.match(new RegExp(`(?:ไม่เกิน|สูงสุด|max(?:imum)?|ห้ามเกิน)\\s*${AMOUNT}`, "i"));
    const payout = payoutText(cell("payout"));
    const conditions = [note, payout].filter(Boolean).join(" · ") || null;
    const termMonths = termOf(product);
    const item: TableRate = {
      institution, product, productType: typeOf(product, cell("type")), termMonths, rate,
      minDeposit: minM ? thaiAmount(minM[1]!, minM[2]) : null,
      maxDeposit: maxM ? thaiAmount(maxM[1]!, maxM[2]) : null,
      conditions, line,
    };
    tierNote.set(item, note);

    const key = `${institution.toLowerCase()}|${product.toLowerCase()}|${termMonths ?? ""}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
      out.push(item);
      return;
    }
    // another tier of the same product
    const [hi, lo] = prev.rate >= item.rate ? [prev, item] : [item, prev];
    const loNote = tierNote.get(lo) ?? "";
    const tier = `${(lo.rate * 100).toFixed(2)}%${loNote ? ` ${loNote}` : ""}`;
    Object.assign(prev, {
      rate: hi.rate,
      conditions: [hi.conditions, tier].filter(Boolean).join(" · "),
      minDeposit: prev.minDeposit ?? item.minDeposit,
      maxDeposit: Math.max(prev.maxDeposit ?? 0, item.maxDeposit ?? 0) || null,
    });
  });
  return { rates: out, skipped };
}
