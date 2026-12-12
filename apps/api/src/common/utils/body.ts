import { BadRequestException } from "@nestjs/common";
import { tr } from "@/common/i18n/locale";

/**
 * Request-body readers. Bodies are JSON, but values may arrive as form strings
 * ("1,234.50", "on") as well as numbers/booleans. Percent fields are in percent (1.5 = 1.5%).
 * Validation failures are 400s with a message meant for the user, in the request's
 * locale: pass `label` already localized, e.g. `num(b, "amount", tr("จำนวนเงิน", "amount"))`.
 */
export type Body = Record<string, unknown>;

export function fail(message: string): never {
  throw new BadRequestException(message);
}

export function str(b: Body, k: string): string {
  const v = b?.[k];
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function optStr(b: Body, k: string): string | null {
  return str(b, k) || null;
}

/** "1,234.50" or 1234.5 -> 1234.5; empty -> null */
export function optNum(b: Body, k: string): number | null {
  const s = str(b, k).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) fail(tr(`ตัวเลขไม่ถูกต้อง: ${k}`, `Invalid number: ${k}`));
  return n;
}

export function num(b: Body, k: string, label = k): number {
  const n = optNum(b, k);
  if (n === null) fail(tr(`กรุณากรอก${label}`, `Please enter ${label}`));
  return n;
}

/** Percent (1.5) -> fraction string for numeric columns ("0.015"). */
export function optPct(b: Body, k: string): string | null {
  const n = optNum(b, k);
  return n === null ? null : String(n / 100);
}

export function optInt(b: Body, k: string): number | null {
  const n = optNum(b, k);
  return n === null ? null : Math.round(n);
}

export function bool(b: Body, k: string): boolean {
  const v = b?.[k];
  return v === true || v === "on" || v === "true" || v === "1" || v === 1;
}
