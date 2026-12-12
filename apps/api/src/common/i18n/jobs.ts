import type { JobResult } from "@thasset/jobs";
import { currentLocale } from "@/common/i18n/locale";

/**
 * @thasset/jobs writes Thai messages (they are also stored in job_runs). For API responses in English,
 * map the known ones here; anything else (e.g. @thasset/market errors, already English) passes through.
 */
const FIXED: Record<string, string> = {
  "ไม่พบรายการ": "Item not found",
  "ยังไม่ได้ใส่ Google ticker": "No Google ticker set",
  "ยังไม่ได้เชื่อมต่อ ก.ล.ต.": "SEC Thailand is not connected yet",
  "ยังไม่ได้เลือกกองทุนจาก ก.ล.ต.": "No SEC Thailand fund selected",
  "รายการนี้ใช้ราคากรอกเอง": "This holding uses a manually entered price",
  "ยังไม่ได้เชื่อมต่อ ธปท.": "Bank of Thailand is not connected yet",
  "ไม่พบธนาคารที่ตรงกัน": "No matching bank",
  "อัปเดตจาก ธปท. ไม่สำเร็จ": "Bank of Thailand update failed",
};

const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^อัปเดตราคา (\d+)\/(\d+) รายการ(?:, ล้มเหลว (\d+))?$/, (_, u, n, f) => `Updated ${u}/${n} prices${f ? `, ${f} failed` : ""}`],
  [/^อัปเดตอัตราดอกเบี้ยจาก ธปท\. (\d+) รายการ$/, (_, u) => `Updated ${u} interest rates from the Bank of Thailand`],
];

export function localizeJobMessage(msg: string): string {
  if (currentLocale() !== "en") return msg;
  if (msg in FIXED) return FIXED[msg]!;
  for (const [re, fn] of PATTERNS) {
    const m = msg.match(re);
    if (m) return fn(...m);
  }
  return msg;
}

export function localizeJobResult(r: JobResult): JobResult {
  if (currentLocale() !== "en") return r;
  return {
    ...r,
    message: localizeJobMessage(r.message),
    failed: r.failed.map((f) => ({ ...f, error: localizeJobMessage(f.error) })),
  };
}
