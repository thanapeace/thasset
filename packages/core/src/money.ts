/** Round to satang (2 decimals) without binary-float drift such as 1.005 -> 1. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Postgres numeric comes back as string; null/undefined/"" become 0. */
export function num(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

const thb = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const thb0 = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });

/** Rounds to `digits`, turning anything that rounds to zero (incl. −0) into a plain 0: never shows "-0". */
export function noNegZero(n: number, digits = 2): number {
  const f = 10 ** digits;
  const r = Math.round(n * f) / f;
  return r === 0 ? 0 : r;
}

export function formatBaht(n: number, digits: 0 | 2 = 2): string {
  return (digits === 0 ? thb0 : thb).format(noNegZero(n, digits));
}

export function formatPct(rate: number, digits = 2): string {
  return `${noNegZero(rate * 100, digits).toFixed(digits)}%`;
}

/** Monthly DCA that still runs on `today` (YYYY-MM-DD): 0 once the plan's end date has passed. */
export function activeDca(h: { monthlyDca: string | number; dcaEndDate?: string | null }, today: string): number {
  return h.dcaEndDate && h.dcaEndDate < today ? 0 : Number(h.monthlyDca) || 0;
}
