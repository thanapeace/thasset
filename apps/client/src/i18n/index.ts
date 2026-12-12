/**
 * Thai / English. Each screen keeps its strings next to it:
 *
 *   export const m = defineMessages({ th: { title: "บัญชี", count: (n: number) => `${n} บัญชี` },
 *                                     en: { title: "Accounts", count: (n: number) => `${n} accounts` } });
 *
 * Server components: `const t = await getMessages(m)` (i18n/server). Client: `const t = useMessages(m)` (i18n/client).
 * `en` must have exactly the shape of `th`, so a missing translation fails the type-check.
 */
export const LOCALES = ["th", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "th";
export const LOCALE_COOKIE = "thasset_lang";
export const LOCALE_NAME: Record<Locale, string> = { th: "ไทย", en: "English" };

export function parseLocale(v: string | null | undefined): Locale | null {
  return LOCALES.includes(v as Locale) ? (v as Locale) : null;
}

/** Accept-Language -> the first supported language the browser lists. */
export function localeFromHeader(h: string | null | undefined): Locale {
  for (const part of (h ?? "").split(",")) {
    const tag = part.trim().slice(0, 2).toLowerCase();
    if (tag === "th" || tag === "en") return tag;
  }
  return DEFAULT_LOCALE;
}

export type Messages<T> = { th: T; en: NoInfer<T> };
export function defineMessages<T>(m: Messages<T>): Messages<T> {
  return m;
}

/** BCP 47 tag for Intl (Thai shows Buddhist-era years; English day-month-year). */
export const intlTag = (l: Locale) => (l === "th" ? "th-TH" : "en-GB");

/** Dates as "11 ธ.ค. 69" / "11 Dec 26". Date-only ISO strings are read as local dates. */
export function formatDate(
  locale: Locale,
  iso: string | Date | null | undefined,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "2-digit" },
) {
  if (!iso) return "–";
  const d = typeof iso === "string" ? new Date(`${iso.slice(0, 10)}T00:00:00`) : iso;
  return d.toLocaleDateString(intlTag(locale), opts);
}

/** "2026-12" -> "ธ.ค. 69" / "Dec 26". */
export function formatMonth(locale: Locale, month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString(intlTag(locale), { month: "short", year: "2-digit" });
}

/** Strings used all over (buttons, generic states). */
export const common = defineMessages({
  th: {
    loadMore: "โหลดเพิ่ม", loadingMore: "กำลังโหลด…", shownOf: (shown: number, total: number) => `แสดง ${shown.toLocaleString()} จาก ${total.toLocaleString()} รายการ`,
    save: "บันทึก", saved: "บันทึกแล้ว", cancel: "ยกเลิก", edit: "แก้ไข", delete: "ลบ", add: "เพิ่ม", working: "กำลังทำ…",
    confirmDelete: "ลบรายการนี้?", error: "เกิดข้อผิดพลาด", none: "ยังไม่มี", other: "อื่นๆ",
    eg: (v: string) => `เช่น ${v}`,
    apiDown: (why: string) => `เชื่อมต่อ API ไม่ได้ (${why})`,
    million: "ล.",
    v: {
      required: "กรุณากรอกช่องนี้",
      min: (n: string) => `ต้องไม่น้อยกว่า ${n}`,
      max: (n: string) => `ต้องไม่เกิน ${n}`,
      minLength: (n: number) => `อย่างน้อย ${n} ตัวอักษร`,
      maxLength: (n: number) => `ไม่เกิน ${n} ตัวอักษร`,
      pattern: "รูปแบบไม่ถูกต้อง",
      email: "อีเมลไม่ถูกต้อง",
      number: "ต้องเป็นตัวเลข",
    },
  },
  en: {
    eg: (v: string) => `e.g. ${v}`,
    loadMore: "Load more", loadingMore: "Loading…", shownOf: (shown: number, total: number) => `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}`,
    save: "Save", saved: "Saved", cancel: "Cancel", edit: "Edit", delete: "Delete", add: "Add", working: "Working…",
    confirmDelete: "Delete this item?", error: "Something went wrong", none: "None yet", other: "Other",
    apiDown: (why: string) => `Can't reach the API (${why})`,
    million: "M",
    v: {
      required: "This field is required",
      min: (n: string) => `Must be at least ${n}`,
      max: (n: string) => `Must be at most ${n}`,
      minLength: (n: number) => `At least ${n} characters`,
      maxLength: (n: number) => `At most ${n} characters`,
      pattern: "Invalid format",
      email: "Invalid email",
      number: "Must be a number",
    },
  },
});
