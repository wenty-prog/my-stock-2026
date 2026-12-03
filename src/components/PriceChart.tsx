"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { monthTicks, niceDomain, useChartWidth } from "./charts/shared";
import type { IDailyBar } from "@/lib/stock/types";

const HEIGHT = 320;
const M = { top: 16, right: 16, bottom: 28, left: 56 };

const fmtPrice = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
const fmtVolume = (n: number) => `${Math.round(n / 1000).toLocaleString("zh-TW")} 張`;

interface IPriceChartProps {
  bars: IDailyBar[];
}

export default function PriceChart({ bars }: IPriceChartProps) {
  const { ref: wrapRef, width } = useChartWidth<HTMLDivElement>(720, 320);
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    const innerW = width - M.left - M.right;
    const innerH = HEIGHT - M.top - M.bottom;
    const closes = bars.map((b) => b.close);
    const { min: yMin, max: yMax, ticks: yTicks } = niceDomain(Math.min(...closes), Math.max(...closes), 5);

    const xAt = (i: number) => M.left + (bars.length <= 1 ? innerW / 2 : (i / (bars.length - 1)) * innerW);
    const yAt = (v: number) => M.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;

    const xTicks = monthTicks(bars.map((b) => b.date), innerW, 80);

    const line = bars.map((b, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(b.close).toFixed(1)}`).join("");
    const area = `${line}L${xAt(bars.length - 1).toFixed(1)},${M.top + innerH}L${xAt(0).toFixed(1)},${M.top + innerH}Z`;

    return { innerW, innerH, xAt, yAt, yTicks, xTicks, line, area };
  }, [bars, width]);

  const indexFromPointer = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = Math.round((px / rect.width) * (bars.length - 1));
    return Math.min(bars.length - 1, Math.max(0, i));
  };

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = hover ?? bars.length - 1;
    setHover(Math.min(bars.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };

  if (bars.length === 0) return <p className="text-sm text-[var(--text-secondary)]">沒有資料</p>;

  const active = hover !== null ? bars[hover] : null;
  const ax = hover !== null ? geo.xAt(hover) : 0;
  const tipLeft = Math.min(Math.max(ax + 12, 0), width - 176);
  const tipFlip = ax + 12 + 164 > width;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`收盤價走勢圖，共 ${bars.length} 個交易日，用左右方向鍵查看每日數值`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] rounded"
      >
        {/* 格線 + Y 軸標籤（recessive） */}
        {geo.yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={geo.yAt(v)} y2={geo.yAt(v)} stroke="var(--grid)" strokeWidth={1} />
            <text x={M.left - 8} y={geo.yAt(v)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)">
              {fmtPrice(v)}
            </text>
          </g>
        ))}
        {geo.xTicks.map((t) => (
          <text key={t.i} x={geo.xAt(t.i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
            {t.label}
          </text>
        ))}

        <path d={geo.area} fill="var(--series-1)" opacity={0.08} />
        <path d={geo.line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {active && hover !== null && (
          <g pointerEvents="none">
            <line x1={ax} x2={ax} y1={M.top} y2={M.top + geo.innerH} stroke="var(--text-secondary)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={ax} cy={geo.yAt(active.close)} r={5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          </g>
        )}

        {/* 命中區比線大：整個繪圖區 */}
        <rect
          x={M.left}
          y={M.top}
          width={geo.innerW}
          height={geo.innerH}
          fill="transparent"
          onPointerMove={(e) => setHover(indexFromPointer(e))}
          onPointerDown={(e) => setHover(indexFromPointer(e))}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute top-2 w-[164px] rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs shadow-[var(--shadow-lg)]"
          style={{ left: tipFlip ? Math.max(0, ax - 12 - 164) : tipLeft }}
        >
          <div className="mb-1 font-medium text-[var(--text-primary)]">{active.date}</div>
          <div className="flex justify-between">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="inline-block h-0.5 w-3 rounded bg-[var(--series-1)]" />收盤
            </span>
            <span className="font-medium tabular-nums text-[var(--text-primary)]">{fmtPrice(active.close)}</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-2 text-[var(--text-secondary)] tabular-nums">
            <span>開 {fmtPrice(active.open)}</span>
            <span>高 {fmtPrice(active.high)}</span>
            <span>低 {fmtPrice(active.low)}</span>
            <span>量 {fmtVolume(active.volume)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
