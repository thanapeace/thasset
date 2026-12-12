/** Today as YYYY-MM-DD in Bangkok. */
export function todayISO() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
}

/** A local calendar Date -> YYYY-MM-DD (avoids the UTC shift of toISOString). */
export function isoDate(d: Date): string;
export function isoDate(d: Date | null): string | null;
export function isoDate(d: Date | null) {
  return d ? d.toLocaleDateString("sv-SE") : null;
}

/** First day of `month` ("YYYY-MM") and of the month after it. */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return { start: `${month}-01`, end: new Date(y, m, 1).toLocaleDateString("sv-SE") };
}
