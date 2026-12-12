import { formatBaht, noNegZero } from "@thasset/core";

export function Money({ value, digits = 2, signed = false, className = "" }: {
  value: number | null | undefined;
  digits?: 0 | 2;
  signed?: boolean;
  className?: string;
}) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className={`num text-ink-3 ${className}`}>–</span>;
  value = noNegZero(value, digits); // −0.004 shows as 0, not "-0"
  const tone = signed ? (value > 0 ? "text-pos" : value < 0 ? "text-neg" : "") : "";
  const sign = signed && value > 0 ? "+" : "";
  return <span className={`num ${tone} ${className}`}>{sign}{formatBaht(value, digits)}</span>;
}

export function Pct({ value, digits = 2, signed = false }: { value: number | null | undefined; digits?: number; signed?: boolean }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className="num text-ink-3">–</span>;
  value = noNegZero(value, digits + 2);
  const tone = signed ? (value > 0 ? "text-pos" : value < 0 ? "text-neg" : "") : "";
  return <span className={`num ${tone}`}>{signed && value > 0 ? "+" : ""}{noNegZero(value * 100, digits).toFixed(digits)}%</span>;
}
