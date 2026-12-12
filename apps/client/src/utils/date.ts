/** Today as YYYY-MM-DD in Bangkok. */
export function todayISO() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
}
