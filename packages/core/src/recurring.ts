/**
 * Dates a monthly schedule falls on. `day` is 1–31; in a shorter month it falls on the last day
 * (day 31 = "last day of every month"). All dates are YYYY-MM-DD strings.
 */
function onDay(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate(); // month is 1-based here
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/**
 * Every date the schedule is due after `after` (exclusive; null = from the start) up to `upTo`
 * (inclusive), within [startDate, endDate]. Oldest first.
 */
export function monthlyDueDates(
  s: { day: number; startDate: string; endDate: string | null },
  after: string | null,
  upTo: string,
): string[] {
  const until = s.endDate && s.endDate < upTo ? s.endDate : upTo;
  const out: string[] = [];
  let [y, m] = s.startDate.split("-").map(Number) as [number, number];
  for (;;) {
    const d = onDay(y, m, s.day);
    if (d > until) break;
    if (d >= s.startDate && (!after || d > after)) out.push(d);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

/** The next date the schedule is due on or after `from`, or null once it has ended. */
export function nextMonthlyDue(s: { day: number; startDate: string; endDate: string | null }, from: string): string | null {
  const start = s.startDate > from ? s.startDate : from;
  const [y, m] = start.split("-").map(Number) as [number, number];
  const here = onDay(y, m, s.day);
  const next = here >= start ? here : onDay(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, s.day);
  return s.endDate && next > s.endDate ? null : next;
}
