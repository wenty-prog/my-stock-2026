"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { monthTicks, niceDomain, tooltipLeft, useChartWidth } from "./shared";

export interface IPoint {
  date: string;
  value: number;
}

interface IMiniLineChartProps {
  title: string;
  data: IPoint[];
  /** 提示框與最新值的格式 */
  format: (v: number) => string;
  /** 軸標籤格式（預設同 format） */
  axisFormat?: (v: number) => string;
  height?: number;
}

const TIP_W = 140;

/** 小型單一序列折線圖：2px 線、十字線＋提示框、鍵盤左右鍵 */
export default function MiniLineChart({ title, data, format, axisFormat = format, height = 160 }: IMiniLineChartProps) {
  const { ref, width } = useChartWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  const M = { top: 10, right: 10, bottom: 22, left: 52 };

  if (data.length === 0) {
    return (
      <figure className="min-w-0">
        <figcaption className="mb-1 text-sm font-medium text-[var(--text-primary)]">{title}</figcaption>
        <p className="text-sm text-[var(--text-secondary)]">沒有資料</p>
      </figure>
    );
  }

  const innerW = width - M.left - M.right;
  const innerH = height - M.top - M.bottom;
  const values = data.map((d) => d.value);
  const dom = niceDomain(Math.min(...values), Math.max(...values), 3);
  const xAt = (i: number) => M.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const yAt = (v: number) => M.top + (1 - (v - dom.min) / (dom.max - dom.min)) * innerH;
  const line = data.map((d, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(d.value).toFixed(1)}`).join("");
  const ticks = monthTicks(data.map((d) => d.date), innerW);
  const last = data[data.length - 1];

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (data.length - 1));
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = hover ?? data.length - 1;
    setHover(Math.min(data.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };

  const active = hover !== null ? data[hover] : null;
  const ax = hover !== null ? xAt(hover) : 0;

  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-[var(--text-primary)]">{title}</span>
        <span className="tabular-nums text-[var(--text-secondary)]">最新 {format(last.value)}</span>
      </figcaption>
      <div ref={ref} className="relative w-full select-none">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${title}，最新 ${format(last.value)}，用左右方向鍵查看每日數值`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className="block rounded outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
        >
          {dom.ticks.map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={yAt(v)} y2={yAt(v)} stroke="var(--grid)" />
              <text x={M.left - 6} y={yAt(v)} dy="0.32em" textAnchor="end" fontSize={10} fill="var(--text-secondary)">
                {axisFormat(v)}
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <text key={t.i} x={xAt(t.i)} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--text-secondary)">
              {t.label}
            </text>
          ))}
          <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {active && (
            <g pointerEvents="none">
              <line x1={ax} x2={ax} y1={M.top} y2={M.top + innerH} stroke="var(--text-secondary)" strokeDasharray="3 3" />
              <circle cx={ax} cy={yAt(active.value)} r={4.5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={M.left}
            y={M.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {active && (
          <div
            className="pointer-events-none absolute top-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs shadow-[var(--shadow-lg)]"
            style={{ left: tooltipLeft(ax, width, TIP_W), width: TIP_W }}
          >
            <div className="text-[var(--text-secondary)]">{active.date}</div>
            <div className="font-medium tabular-nums text-[var(--text-primary)]">{format(active.value)}</div>
          </div>
        )}
      </div>
    </figure>
  );
}
