"use client";

import { useState } from "react";
import { formatAxis, formatMoney, type MonthTotals } from "@/lib/finance";

/** Rounds a max value up to a clean axis top (1 / 2 / 2.5 / 5 × 10ⁿ). */
function niceMax(value: number): number {
  if (value <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= value) ?? 10;
  return step * pow;
}

function Tooltip({
  x,
  y,
  title,
  rows,
}: {
  x: number;
  y: number;
  title: string;
  rows: Array<{ label: string; value: string; color?: string }>;
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-2xl border border-veil/[0.1] bg-surface px-3.5 py-2.5 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.5)]"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <div className="whitespace-nowrap text-[11.5px] text-ink-3">{title}</div>
      {rows.map((row) => (
        <div key={row.label} className="mt-1 flex items-center gap-2 whitespace-nowrap">
          {row.color && <span className="h-0.5 w-3 rounded-full" style={{ background: row.color }} />}
          <span className="text-[13px] font-semibold text-ink tabular-nums">{row.value}</span>
          <span className="text-[11.5px] text-ink-3">{row.label}</span>
        </div>
      ))}
    </div>
  );
}

function monthLabel(month: string): string {
  return `${Number(month.slice(5))}月`;
}

/* ------------------------------------------------------------------ */
/* Income vs expense, last six months                                  */
/* ------------------------------------------------------------------ */

export function MonthlyBars({ data, mask }: { data: MonthTotals[]; mask: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 520;
  const H = 220;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.income, d.expense))));
  const band = innerW / data.length;
  const bar = Math.min(18, band / 3.2);
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const money = (n: number) => (mask ? "¥ ••••" : formatMoney(n));

  const column = (x: number, value: number, color: string) => {
    if (value <= 0) return null;
    const top = y(value);
    const h = pad.t + innerH - top;
    const r = Math.min(4, h);
    return (
      <path
        d={`M ${x} ${pad.t + innerH} V ${top + r} Q ${x} ${top} ${x + r} ${top} H ${x + bar - r} Q ${x + bar} ${top} ${x + bar} ${top + r} V ${pad.t + innerH} Z`}
        fill={color}
      />
    );
  };

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-xs text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--chart-income)" }} />
          收入
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--chart-expense)" }} />
          支出
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="近 6 个月收入与支出">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-veil)" strokeOpacity={0.1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
                {mask ? "" : formatAxis(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = pad.l + band * i + band / 2;
            return (
              <g key={d.month}>
                {hover === i && (
                  <rect x={pad.l + band * i + 2} y={pad.t} width={band - 4} height={innerH} rx={8} fill="var(--color-veil)" fillOpacity={0.05} />
                )}
                {column(cx - bar - 1, d.income, "var(--chart-income)")}
                {column(cx + 1, d.expense, "var(--chart-expense)")}
                <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">
                  {monthLabel(d.month)}
                </text>
                <rect
                  x={pad.l + band * i}
                  y={pad.t}
                  width={band}
                  height={innerH + pad.b}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.month} 收入 ${money(d.income)}，支出 ${money(d.expense)}`}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="outline-none"
                />
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <Tooltip
            x={((pad.l + band * hover + band / 2) / W) * 100}
            y={(y(Math.max(data[hover].income, data[hover].expense)) / H) * 100 - 3}
            title={data[hover].month}
            rows={[
              { label: "收入", value: money(data[hover].income), color: "var(--chart-income)" },
              { label: "支出", value: money(data[hover].expense), color: "var(--chart-expense)" },
            ]}
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* This month's spending by category                                   */
/* ------------------------------------------------------------------ */

export function CategoryBars({
  data,
  mask,
}: {
  data: Array<{ category: string; amount: number }>;
  mask: boolean;
}) {
  const max = Math.max(1, ...data.map((d) => d.amount));
  const total = data.reduce((s, d) => s + d.amount, 0);
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li
          key={d.category}
          className="group grid grid-cols-[72px_1fr_auto] items-center gap-3"
          title={`${d.category} · 占本月支出 ${Math.round((d.amount / total) * 100)}%`}
        >
          <span className="truncate text-[13px] text-ink-2">{d.category}</span>
          <span className="h-4">
            <span
              className="block h-full rounded-r-[4px] bg-[var(--chart-expense)] transition-[width,filter] group-hover:brightness-110"
              style={{ width: `${Math.max(1.5, (d.amount / max) * 100)}%` }}
            />
          </span>
          <span className="text-[13px] font-medium text-ink tabular-nums">
            {mask ? "••••" : formatMoney(d.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Net worth over time                                                 */
/* ------------------------------------------------------------------ */

export function NetWorthLine({
  data,
  mask,
}: {
  data: Array<{ date: string; netWorth: number }>;
  mask: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 520;
  const H = 200;
  const pad = { l: 48, r: 14, t: 14, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const values = data.map((d) => d.netWorth);
  const lo = Math.min(0, ...values);
  const hi = niceMax(Math.max(...values, 1));
  const x = (i: number) => pad.l + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - ((v - lo) / (hi - lo)) * innerH;
  const line = data.map((d, i) => `${i ? "L" : "M"} ${x(i).toFixed(1)} ${y(d.netWorth).toFixed(1)}`).join(" ");
  const area = `${line} L ${x(data.length - 1).toFixed(1)} ${y(lo)} L ${x(0).toFixed(1)} ${y(lo)} Z`;
  const last = data.length - 1;
  const active = hover ?? last;
  const money = (n: number) => (mask ? "¥ ••••" : formatMoney(n));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let nearest = 0;
    data.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(nearest) - px)) nearest = i;
    });
    setHover(nearest);
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none"
        role="img"
        aria-label="净资产走势"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-veil)" strokeOpacity={0.1} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
              {mask ? "" : formatAxis(t)}
            </text>
          </g>
        ))}
        <path d={area} fill="var(--color-accent)" fillOpacity={0.1} />
        <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} stroke="var(--color-ink-3)" strokeOpacity={0.5} />
        )}
        <circle cx={x(active)} cy={y(data[active].netWorth)} r={5} fill="var(--color-accent)" stroke="var(--color-surface)" strokeWidth={2} />
        <text x={x(0)} y={H - 8} textAnchor="start" fontSize="11" fill="var(--color-ink-3)">
          {data[0].date.slice(5)}
        </text>
        {data.length > 1 && (
          <text x={x(last)} y={H - 8} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
            {data[last].date.slice(5)}
          </text>
        )}
      </svg>
      {hover !== null && (
        <Tooltip
          x={(x(hover) / W) * 100}
          y={(y(data[hover].netWorth) / H) * 100 - 5}
          title={data[hover].date}
          rows={[{ label: "净资产", value: money(data[hover].netWorth), color: "var(--color-accent)" }]}
        />
      )}
    </div>
  );
}
