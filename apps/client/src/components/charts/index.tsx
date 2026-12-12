/**
 * Small SVG charts that render on the server (no hover state): donut, progress ring,
 * segmented meter and a stacked share bar. Colours come from the theme's chart palette.
 */

/** Chart palette in order: categories, legends, donut slices. */
import { useId } from "react";

export const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"] as const;
export const chartColor = (i: number) => CHART_COLORS[i % CHART_COLORS.length]!;

export type Slice = { label: string; value: number; color?: string };

/** Ring of slices that meet edge to edge, swept in clockwise on load; `children` sits in the hole. */
export function Donut({ slices, size = 200, thickness = 26, label, children }: {
  slices: Slice[]; size?: number; thickness?: number; label: string; children?: React.ReactNode;
}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const parts = slices.filter((s) => s.value > 0);
  // the slices sit under a ring mask whose stroke is drawn in from 12 o'clock (see .donut-sweep)
  const maskId = `donut-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const mid = size / 2;
  let offset = 0;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="-rotate-90">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={size} height={size}>
            <circle className="donut-sweep" cx={mid} cy={mid} r={r} fill="none" stroke="white" strokeWidth={thickness + 2} pathLength={1} strokeDasharray="1 1" />
          </mask>
        </defs>
        <circle cx={mid} cy={mid} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={thickness} />
        {total > 0 ? (
          <g mask={`url(#${maskId})`}>
            {parts.map((s, i) => {
              const len = (s.value / total) * c;
              const el = (
                <circle key={i} cx={mid} cy={mid} r={r} fill="none" stroke={s.color ?? chartColor(i)} strokeWidth={thickness}
                  // a hair longer than its share so neighbouring slices overlap instead of leaving a seam
                  strokeDasharray={`${len + (parts.length > 1 ? 0.5 : 0)} ${c}`} strokeDashoffset={-offset}>
                  <title>{s.label}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
          </g>
        ) : null}
      </svg>
      {children ? <div className="donut-hole absolute inset-0 grid place-items-center text-center">{children}</div> : null}
    </div>
  );
}

/** Legend rows for a donut: colour dot, label, share and an optional value. */
export function Legend({ slices, value }: { slices: Slice[]; value?: (s: Slice) => React.ReactNode }) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  return (
    <ul className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
      {slices.map((s, i) => (
        <li key={s.label} className="flex min-w-0 items-center gap-2">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color ?? chartColor(i) }} />
          <span className="truncate text-ink-2">{s.label}</span>
          <span className="ml-auto shrink-0 num text-ink-3">{value ? value(s) : `${Math.round((s.value / total) * 100)}%`}</span>
        </li>
      ))}
    </ul>
  );
}

/** Progress ring with the percentage in the middle (0–1, clamped). */
export function Ring({ value, size = 48, thickness = 5, color = "var(--chart-1)", label }: {
  value: number; size?: number; thickness?: number; color?: string; label: string;
}) {
  const p = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label} ${Math.round(p * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={thickness} />
        {p > 0 ? <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round" strokeDasharray={`${p * c} ${c}`} /> : null}
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-semibold num">{Math.round(p * 100)}%</span>
    </div>
  );
}

/** A bar cut into segments: filled up to `value` (0–1), like a usage meter. */
export function Meter({ value, segments = 12, color = "var(--chart-1)", warnAt = 0.7, label }: {
  value: number; segments?: number; color?: string; warnAt?: number; label: string;
}) {
  const p = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const fill = p >= warnAt ? "var(--neg)" : color;
  return (
    <div className="flex gap-1" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
      {Array.from({ length: segments }, (_, i) => {
        const part = Math.max(0, Math.min(1, p * segments - i));
        return (
          <span key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
            <span className="block h-full rounded-full" style={{ width: `${part * 100}%`, background: fill }} />
          </span>
        );
      })}
    </div>
  );
}

/**
 * One long bar filled up to `value` (0–1) with the palette gradient; past `warnAt` the fill turns
 * from the brand colours toward the warning colour, and full (≥ 1) it is the negative colour.
 */
export function GradientBar({ value, warnAt = 0.9, label }: { value: number; warnAt?: number; label: string }) {
  const p = Math.max(0, Number.isFinite(value) ? value : 0);
  const fill = Math.min(1, p);
  const background = p >= 1 ? "var(--neg)"
    : p >= warnAt ? "linear-gradient(90deg, var(--secondary), var(--warn))"
    : "linear-gradient(90deg, var(--secondary), var(--highlight))";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2" role="meter" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill * 100)}>
      {/* the gradient spans the whole track, so a short fill shows only its start */}
      <div className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${fill * 100}%`, background, backgroundSize: fill > 0 ? `${100 / fill}% 100%` : undefined }} />
    </div>
  );
}

/** One horizontal bar split by share (e.g. where the money sits). */
export function ShareBar({ slices, label }: { slices: Slice[]; label: string }) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  return (
    <div className="flex h-2.5 gap-1" role="img" aria-label={label}>
      {total > 0 ? slices.filter((s) => s.value > 0).map((s, i) => (
        <span key={s.label} className="h-full rounded-full" title={s.label} style={{ width: `${(s.value / total) * 100}%`, background: s.color ?? chartColor(i) }} />
      )) : <span className="h-full flex-1 rounded-full bg-surface-2" />}
    </div>
  );
}
