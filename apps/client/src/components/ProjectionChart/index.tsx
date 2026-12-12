"use client";

import { useState } from "react";
import { formatBaht } from "@thasset/core";
import { compact, ticks, useWidth } from "@/hooks/useWidth";
import { useLocale, useMessages } from "@/i18n/client";
import { projectionChartMessages } from "./messages";

export type ProjectionPoint = { age: number; balance: number; target: number | null; phase: "saving" | "retired" };

const H = 280;
const PAD = { t: 16, r: 96, b: 28, l: 52 };

/**
 * Projected balance (money of each year) vs the target, which grows with inflation until
 * retirement. Ends of both lines are direct-labelled; crosshair + tooltip on hover.
 */
export function ProjectionChart({ points, retireAge }: { points: ProjectionPoint[]; retireAge: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const locale = useLocale();
  const t = useMessages(projectionChartMessages);
  if (points.length < 2) return null;
  const max = Math.max(1, ...points.map((p) => Math.max(p.balance, p.target ?? 0)));
  const ys = ticks(max);
  const top = ys[ys.length - 1]!;
  const a0 = points[0]!.age;
  const a1 = points[points.length - 1]!.age;
  const iw = width - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (age: number) => PAD.l + ((age - a0) / (a1 - a0)) * iw;
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const line = (pts: { age: number; v: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.age).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const bal = points.map((p) => ({ age: p.age, v: p.balance }));
  const tgt = points.filter((p) => p.target !== null).map((p) => ({ age: p.age, v: p.target! }));
  const lastBal = bal[bal.length - 1]!;
  const lastTgt = tgt[tgt.length - 1];
  const xTicks = points.filter((p) => (p.age - a0) % 5 === 0 || p.age === retireAge).map((p) => p.age);
  const hp = hover !== null ? points[hover] : null;

  // keep the two end labels apart
  let yBalLabel = y(lastBal.v);
  const yTgtLabel = lastTgt ? y(lastTgt.v) : null;
  if (yTgtLabel !== null && Math.abs(yBalLabel - yTgtLabel) < 14 && x(lastTgt!.age) > x(lastBal.age) - 60) yBalLabel = yTgtLabel + (yBalLabel >= yTgtLabel ? 14 : -14);

  function onMove(e: React.MouseEvent<SVGRectElement>) {
    const rect = (e.target as SVGRectElement).getBoundingClientRect();
    const age = a0 + ((e.clientX - rect.left) / rect.width) * (a1 - a0);
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(age - a0))));
  }

  return (
    <div className="relative" ref={ref}>
      <svg width={width} height={H} role="img" aria-label={t.aria}>
        {ys.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={PAD.l + iw} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" />
            <text x={PAD.l - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--ink-3)">{compact(v, locale)}</text>
          </g>
        ))}
        {xTicks.map((a) => (
          <text key={a} x={x(a)} y={H - 8} textAnchor="middle" fontSize={12} fill={a === retireAge ? "var(--ink)" : "var(--ink-3)"}>{a}</text>
        ))}
        <line x1={x(retireAge)} x2={x(retireAge)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--ink-3)" strokeDasharray="2 3" />
        <text x={x(retireAge) + 4} y={PAD.t + 10} fontSize={12} fill="var(--ink-2)">{t.retire}</text>
        {tgt.length > 1 ? <path d={line(tgt)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 4" /> : null}
        <path d={line(bal)} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
        <text x={x(lastBal.age) + 6} y={yBalLabel} dy="0.32em" fontSize={12} fill="var(--ink)">{t.projected}</text>
        {lastTgt ? <text x={x(lastTgt.age) + 6} y={yTgtLabel!} dy="0.32em" fontSize={12} fill="var(--ink-2)">{t.target}</text> : null}
        {hp ? (
          <g pointerEvents="none">
            <line x1={x(hp.age)} x2={x(hp.age)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--ink-3)" />
            <circle cx={x(hp.age)} cy={y(hp.balance)} r={4.5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
            {hp.target !== null ? <circle cx={x(hp.age)} cy={y(hp.target)} r={4.5} fill="var(--ink-2)" stroke="var(--surface)" strokeWidth={2} /> : null}
          </g>
        ) : null}
        <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </svg>
      {hp && hover !== null ? (
        <div className="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-sm"
          style={{ left: Math.min(width - 190, Math.max(0, x(hp.age) + 10)) }}>
          <div className="mb-1 font-medium">{t.age(hp.age)} · {hp.phase === "saving" ? t.saving : t.retired}</div>
          <div className="flex justify-between gap-4"><span className="text-ink-2">{t.projected}</span><span className="num">{formatBaht(hp.balance, 0)}</span></div>
          {hp.target !== null ? <div className="flex justify-between gap-4"><span className="text-ink-2">{t.target}</span><span className="num">{formatBaht(hp.target, 0)}</span></div> : null}
        </div>
      ) : null}
      <p className="mt-1 hint">{t.note}</p>
    </div>
  );
}
