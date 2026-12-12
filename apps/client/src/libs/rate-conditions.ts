/**
 * A deposit product's condition notes, without what the page already shows: repeated parts, and,
 * when the product has a balance-tier table, the parts that only restate the tiers or the rate range
 * ("ยอดเงินฝากไม่เกิน 10,000 บาท ดอกเบี้ย 3.00%", "(เฉลี่ย …)", "ขั้นบันได… อัตราก้าวหน้า").
 * Other conditions (bonuses, payout, who may open) stay.
 */
const TIER_WORDS = /ยอดเงินฝาก|ยอดฝาก|เงินฝากตั้งแต่|ส่วนที่เกิน|ต่ำสุดและสูงสุด|เฉลี่ย|ขั้นบันได|อัตราก้าวหน้า|ขึ้นกับยอด|ตามยอดเงิน|balance|tier/i;
const BONUS_WORDS = /โบนัส|พิเศษ|เพิ่ม|bonus|extra/i;

export function tidyConditions(text: string | null | undefined, hasTiers: boolean): string | null {
  if (!text) return null;
  const seen = new Set<string>();
  const parts = text
    .split(/\s*·\s*|\n+/)
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      const key = p.replace(/\s+/g, "").toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      if (!hasTiers) return true;
      const tierOnly = TIER_WORDS.test(p) && !BONUS_WORDS.test(p);
      return !tierOnly;
    });
  return parts.length ? parts.join(" · ") : null;
}
