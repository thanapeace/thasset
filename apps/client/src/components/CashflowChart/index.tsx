"use client";

import { useId, useState } from "react";
import { formatBaht } from "@thasset/core";
import { compact, ticks, useWidth } from "@/hooks/useWidth";
import { useLocale, useMessages } from "@/i18n/client";
import { cashflowChartMessages } from "./messages";

type Row = { month: string; label: string; income: number; expense: number };

const H = 240;
const PAD = { t: 28, r: 12, b: 26, l: 44 };

/** Smooth line through points (monotone-ish cubic: control points a third of the way across). */
function smooth(pts: [number, number][]): string {
  if (pts.length === 0) return "";
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const dx = (x1 - x0) / 3;
    d += ` C${x0 + dx},${y0} ${x1 - dx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** Income vs expense per month: two soft areas, a hover guide with a value pill, legend and table view. */
export function CashflowChart({ rows }: { rows: Row[] }) {
  const locale = useLocale();
  const t = useMessages(cashflowChartMessages);
  const uid = useId().replace(/:/g, "");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...rows.flatMap((r) => [r.income, r.expense]));
  const ys = ticks(max);
  const top = ys[ys.length - 1]!;
  const iw = width - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const step = rows.length > 1 ? iw / (rows.length - 1) : 0;
  const x = (i: number) => PAD.l + (rows.length > 1 ? step * i : iw / 2);
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const base = PAD.t + ih;
  const series = [
    { key: "income" as const, color: "var(--income)", name: t.income },
    { key: "expense" as const, color: "var(--expense)", name: t.expense },
  ];
  const h = hover !== null ? rows[hover] : null;

  return (
    <div className="relative" ref={ref}>
      <div className="mb-1 flex justify-end gap-4 text-xs text-ink-2">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: s.color }} />{s.name}</span>
        ))}
      </div>
      <svg width={width} height={H} role="img" aria-label={t.aria} onMouseLeave={() => setHover(null)}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {ys.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" strokeDasharray={v === 0 ? undefined : "3 4"} />
            <text x={PAD.l - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--ink-3)">{compact(v, locale)}</text>
          </g>
        ))}
        {series.map((s) => {
          const pts = rows.map((r, i) => [x(i), y(r[s.key])] as [number, number]);
          const line = smooth(pts);
          return (
            <g key={s.key}>
              {pts.length > 1 ? <path d={`${line} L${pts[pts.length - 1]![0]},${base} L${pts[0]![0]},${base} Z`} fill={`url(#${uid}-${s.key})`} /> : null}
              <path d={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" />
            </g>
          );
        })}
        {h && hover !== null ? (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t - 6} y2={base} stroke="var(--ink-3)" strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(h[s.key])} r={5} fill="var(--surface)" stroke={s.color} strokeWidth={2.5} />
            ))}
          </g>
        ) : null}
        {rows.map((r, i) => (
          <g key={r.month}>
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize={12} fill={hover === i ? "var(--ink)" : "var(--ink-3)"}>{r.label}</text>
            <rect x={x(i) - (step || iw) / 2} y={PAD.t} width={step || iw} height={ih + PAD.b} fill="transparent" tabIndex={0}
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          </g>
        ))}
      </svg>
      {h && hover !== null ? (
        <div className="pointer-events-none absolute top-6 z-10 w-44 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(width - 176, Math.max(0, x(hover) - 88)) }}>
          <div className="mb-1 font-medium">{h.label}</div>
          {series.map((s) => (
            <div key={s.key} className="flex justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span>
              <span className="num">{formatBaht(h[s.key], 0)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-4 border-t border-line pt-1"><span className="text-ink-2">{t.net}</span><span className="num">{formatBaht(h.income - h.expense, 0)}</span></div>
        </div>
      ) : null}
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-ink-3">{t.table}</summary>
        <table className="mt-2 w-full">
          <thead><tr><th className="th">{t.month}</th><th className="th text-right">{t.income}</th><th className="th text-right">{t.expense}</th><th className="th text-right">{t.net}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.month} className="border-t border-line"><td className="td">{r.label}</td><td className="td num text-right">{formatBaht(r.income, 0)}</td><td className="td num text-right">{formatBaht(r.expense, 0)}</td><td className="td num text-right">{formatBaht(r.income - r.expense, 0)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </div>
  );
}
