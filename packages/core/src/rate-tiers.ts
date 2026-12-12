/**
 * Balance tiers in a deposit product's conditions (BOT comparison export), e.g.
 *
 *   0.50% - 1.35%* ขึ้นกับยอดเงินฝาก
 *   <= 1,000,000 บาท : 1.35%
 *   > 1,000,000 : 0.50%
 *   *0.50% … โดยจะได้รับดอกเบี้ยอัตรานี้สำหรับยอดเงินฝากทั้งหมด
 *
 * Two ways banks apply them:
 * - "whole": the whole balance earns the rate of the tier it falls in ("สำหรับยอดเงินฝากทั้งหมด",
 *   "ทั้งจำนวน", "ตั้งแต่บาทแรก");
 * - "progressive": each slice earns its own tier's rate ("อัตราก้าวหน้า", "ส่วนที่เกิน",
 *   "(เฉลี่ย x% - y%)").
 */

export interface RateTier {
  /** lower bound in baht (0 = from the first baht) */
  min: number;
  minInclusive: boolean;
  /** upper bound in baht; null = no limit */
  max: number | null;
  maxInclusive: boolean;
  /** gross, fraction */
  rate: number;
}

export interface RateTiers {
  mode: "whole" | "progressive";
  tiers: RateTier[];
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const num = (s: string) => Number(s.replace(/,/g, ""));
const PCT = /(\d+(?:\.\d+)?)\s*%/;

/**
 * The amount part of a tier line → bounds, or null when the line isn't a tier. `first`: no tier
 * before it, which settles a "?" (a ≤ / ≥ the export lost): ≤ on the first line, ≥ after.
 */
function bounds(head: string, first: boolean): Omit<RateTier, "rate"> | null {
  const h = thaiAmounts(head).replace(/^[•·\-–'\s]+/, "").replace(/\*+/g, "").replace(/<\s*=/g, "<=").replace(/>\s*=/g, ">=").replace(/\?/g, first ? "<=" : ">=")
    .replace(/บาท/g, " ").replace(/\s+/g, " ").trim();
  let m: RegExpMatchArray | null;
  // "มากกว่า 1,000,000 ถึง 5,000,000"
  if ((m = h.match(new RegExp(String.raw`(?:มากกว่า|เกิน)\s*${NUM}\s*(?:แต่)?\s*(?:ไม่เกิน|ถึง)\s*${NUM}`)))) {
    return { min: num(m[1]!), minInclusive: false, max: num(m[2]!), maxInclusive: true };
  }
  // "ตั้งแต่ 100,000 แต่ไม่เกิน 5,000,000" / "ตั้งแต่ 100,000 ถึง 5,000,000"
  if ((m = h.match(new RegExp(String.raw`ตั้งแต่\s*${NUM}\s*(?:แต่)?\s*(?:ไม่เกิน|ถึง)\s*${NUM}`)))) {
    return { min: num(m[1]!), minInclusive: true, max: num(m[2]!), maxInclusive: true };
  }
  // ranges: "1,000 - 9,999", "1,000 - <10,000", ">10,000 บาท - <=50,000", "ตั้งแต่ 1,000 - 9,999"
  if ((m = h.match(new RegExp(String.raw`(>=|>)?\s*${NUM}\s*-\s*(<=|<)?\s*${NUM}`)))) {
    return { min: num(m[2]!), minInclusive: m[1] !== ">", max: num(m[4]!), maxInclusive: m[3] !== "<" };
  }
  if ((m = h.match(new RegExp(String.raw`(<=|<|ไม่เกิน|น้อยกว่า)\s*${NUM}`)))) {
    return { min: 0, minInclusive: true, max: num(m[2]!), maxInclusive: m[1] === "<=" || m[1] === "ไม่เกิน" };
  }
  if ((m = h.match(new RegExp(String.raw`(>=|>|ตั้งแต่|ส่วนที่เกิน|เกิน|มากกว่า)\s*${NUM}`)))) {
    return { min: num(m[2]!), minInclusive: m[1] === ">=" || m[1] === "ตั้งแต่", max: null, maxInclusive: false };
  }
  // "500,000,000 บาทขึ้นไป"
  if ((m = h.match(new RegExp(String.raw`${NUM}\s*ขึ้นไป`)))) return { min: num(m[1]!), minInclusive: true, max: null, maxInclusive: false };
  return null;
}

/** One tier per line: "<amount> : 1.35%", "<amount> ดอกเบี้ย 1.35%" or "<amount> 0.90%". */
function tierLine(raw: string, first: boolean): RateTier | null {
  const line = thaiAmounts(raw).replace(/ได้รับดอกเบี้ย/g, "ดอกเบี้ย");
  const split = line.match(/^(.*?)(?::|ดอกเบี้ย|อัตราดอกเบี้ย)\s*(.*)$/) ?? line.match(/^(.*?\d[\d,]*\D*?)\s+(\d+(?:\.\d+)?\s*%.*)$/); // the rate is a separate word
  if (!split) return null;
  const b = bounds(split[1]!, first);
  const pct = split[2]!.match(PCT);
  if (!b || !pct) return null;
  return { ...b, rate: Math.round(Number(pct[1]) * 10_000) / 1_000_000 }; // 6 decimals, like the rate column
}

/** Tiers from the conditions text (lines split by newline or " · "), or null when it has none. */
export function parseRateTiers(text: string | null | undefined): RateTiers | null {
  if (!text || !/ขึ้นกับยอดเงิน|ยอดเงินฝาก|บาท\s*:/.test(text)) return null;
  const lines = text.split(/\n| · | ; /).map((l) => l.trim()).filter(Boolean);
  // the first block of tiers: later blocks ("อัตราดอกเบี้ยรวมโบนัส (1)" …) need extra conditions
  const tiers: RateTier[] = [];
  for (const l of lines) {
    if (l.startsWith("*") || l.startsWith("-")) continue;
    if (tiers.length && /ขึ้นกับยอดเงิน|โบนัส/.test(l)) break;
    const t = tierLine(l, tiers.length === 0);
    if (!t) continue;
    // a list of upper limits only ("<= 100,000", "<= 2,000,000", …): each starts where the last ended
    const prev = tiers.at(-1);
    if (prev && t.min === 0 && prev.max !== null) { t.min = prev.max; t.minInclusive = !prev.maxInclusive; }
    tiers.push(t);
  }
  if (tiers.length < 2) return null;
  tiers.sort((a, b) => a.min - b.min);
  return { mode: tierMode(text), tiers };
}

/**
 * Whole balance or stepped. The export's "วิธีคิดอัตราดอกเบี้ย" says it outright ("คิดแบบอัตราก้าวหน้า"
 * = stepped, "คิดแบบยอดรวม" = whole); otherwise the wording: "ส่วนที่เกิน", "(เฉลี่ย …)" mean stepped,
 * "สำหรับยอดเงินฝากทั้งหมด", "ทั้งจำนวน" whole, and with both, whole (only a top slice is stepped).
 */
function tierMode(text: string): RateTiers["mode"] {
  if (/คิดแบบอัตราก้าวหน้า/.test(text)) return "progressive";
  if (/คิดแบบยอดรวม/.test(text)) return "whole";
  const whole = /สำหรับยอดเงินฝากทั้งหมด|ทั้งจำนวน|ตั้งแต่บาทแรก/.test(text);
  const stepped = /อัตราก้าวหน้า|ส่วนที่เกิน|ส่วนที่มากกว่า|\(เฉลี่ย/.test(text);
  return stepped && !whole ? "progressive" : "whole";
}

/** "1 ล้าน" → "1000000", "5 แสน" → "500000", "1 ล้าน 9 แสน" → "1900000" (amounts written in words) */
function thaiAmounts(s: string): string {
  return s
    // "1 ล้าน 9 แสน" = 1,900,000 (one amount, not two)
    .replace(/(\d+(?:\.\d+)?)\s*ล้าน\s*(\d+(?:\.\d+)?)\s*แสน/g, (_, m: string, h: string) => String(Math.round(Number(m) * 1_000_000 + Number(h) * 100_000)))
    .replace(/(\d+(?:\.\d+)?)\s*(ล้าน|แสน)/g, (_, n: string, unit: string) =>
      String(Math.round(Number(n) * (unit === "ล้าน" ? 1_000_000 : 100_000))));
}

const inTier = (t: RateTier, x: number) =>
  (t.minInclusive ? x >= t.min : x > t.min) && (t.max === null || (t.maxInclusive ? x <= t.max : x < t.max));

/**
 * The effective annual rate on `balance` (gross, fraction). Without tiers, or with no balance,
 * it is the product's headline `rate`. Whole: the tier the balance falls in (below the first
 * tier, the first one's). Progressive: interest of each slice over the whole balance.
 */
export function rateAt(rate: number, tiers: RateTiers | null | undefined, balance: number): number {
  if (!tiers?.tiers.length || !(balance > 0)) return rate;
  const list = tiers.tiers;
  if (tiers.mode === "whole") return (list.find((t) => inTier(t, balance)) ?? (balance < list[0]!.min ? list[0]! : list.at(-1)!)).rate;
  let interest = 0;
  for (const t of list) {
    const top = Math.min(balance, t.max ?? Infinity);
    if (top > t.min) interest += (top - t.min) * t.rate;
  }
  return interest / balance;
}

/** Lowest and highest tier rates, for a "0.50% – 1.35%" label. */
export function tierRange(tiers: RateTiers | null | undefined): [number, number] | null {
  if (!tiers?.tiers.length) return null;
  const r = tiers.tiers.map((t) => t.rate);
  return [Math.min(...r), Math.max(...r)];
}

/**
 * The best effective rate any balance can get: the headline to show ("up to"). Whole: the top
 * tier rate. Progressive: the best average, checked at each tier's edges.
 */
export function bestRate(rate: number, tiers: RateTiers | null | undefined): number {
  if (!tiers?.tiers.length) return rate;
  if (tiers.mode === "whole") return Math.max(...tiers.tiers.map((t) => t.rate));
  const points = tiers.tiers.flatMap((t) => [t.min + 1, t.max ?? t.min * 2 + 1]).filter((x) => x > 0);
  return Math.max(...points.map((b) => rateAt(rate, tiers, b)));
}
