"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { fmtCompact, fmtSignedLots, monthTicks, niceDomain, tooltipLeft, useChartWidth } from "./shared";
import type { IPoint } from "./MiniLineChart";

interface INetBarChartProps {
  title: string;
  data: IPoint[];
  /** 共用 Y 軸範圍（small multiples 互相比較用）；不給就依自身資料 */
  domain?: { lo: number; hi: number };
  height?: number;
}

const TIP_W = 130;

/**
 * 買賣超長條圖：以 0 為基準線，正值（買超）往上、負值（賣超）往下。
 * 台股慣例買超紅、賣超綠；提示框另以「買超／賣超」文字標示，不只靠顏色。
 */
export default function NetBarChart({ title, data, domain, height = 150 }: INetBarChartProps) {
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
  const vals = data.map((d) => d.value);
  const lo = Math.min(0, domain?.lo ?? Math.min(...vals));
  const hi = Math.max(0, domain?.hi ?? Math.max(...vals));
  const dom = niceDomain(lo, hi, 3, 0.04);
  const yAt = (v: number) => M.top + (1 - (v - dom.min) / (dom.max - dom.min)) * innerH;
  const band = innerW / data.length;
  const gap = band >= 6 ? 2 : band >= 3 ? 1 : 0;
  const barW = Math.max(1, band - gap);
  const xAt = (i: number) => M.left + i * band + gap / 2;
  const y0 = yAt(0);
  const ticks = monthTicks(data.map((d) => d.date), innerW);
  const last = data[data.length - 1];

  /** 只把資料端做成圓角，基準線那端保持方角 */
  const barPath = (i: number, v: number) => {
    const x = xAt(i);
    const y = yAt(v);
    const h = Math.abs(y - y0);
    const r = Math.min(barW >= 8 ? 4 : 0, h, barW / 2);
    if (v >= 0) {
      return `M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + barW - r}Q${x + barW},${y} ${x + barW},${y + r}V${y0}Z`;
    }
    return `M${x},${y0}V${y - r}Q${x},${y} ${x + r},${y}H${x + barW - r}Q${x + barW},${y} ${x + barW},${y - r}V${y0}Z`;
  };

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * data.length);
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = hover ?? data.length - 1;
    setHover(Math.min(data.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };

  const active = hover !== null ? data[hover] : null;
  const ax = hover !== null ? xAt(hover) + barW / 2 : 0;

  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-[var(--text-primary)]">{title}</span>
        <span className="tabular-nums text-[var(--text-secondary)]">最新 {fmtSignedLots(last.value)}</span>
      </figcaption>
      <div ref={ref} className="relative w-full select-none">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${title}買賣超，最新 ${fmtSignedLots(last.value)}，用左右方向鍵查看每日數值`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className="block rounded outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
        >
          {dom.ticks.map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={yAt(v)} y2={yAt(v)} stroke="var(--grid)" />
              <text x={M.left - 6} y={yAt(v)} dy="0.32em" textAnchor="end" fontSize={10} fill="var(--text-secondary)">
                {fmtCompact(v)}
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <text key={t.i} x={xAt(t.i) + barW / 2} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--text-secondary)">
              {t.label}
            </text>
          ))}
          {data.map((d, i) =>
            d.value === 0 ? null : (
              <path
                key={d.date}
                d={barPath(i, d.value)}
                fill={d.value > 0 ? "var(--up)" : "var(--down)"}
                opacity={hover === null || hover === i ? 1 : 0.45}
              />
            ),
          )}
          <line x1={M.left} x2={width - M.right} y1={y0} y2={y0} stroke="var(--text-secondary)" strokeWidth={1} />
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
            <div className="font-medium tabular-nums text-[var(--text-primary)]">
              {active.value > 0 ? "買超" : active.value < 0 ? "賣超" : "持平"} {fmtSignedLots(active.value)}
            </div>
          </div>
        )}
      </div>
    </figure>
  );
}
