import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison of two secrets (false when either is empty). */
export function sameSecret(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
