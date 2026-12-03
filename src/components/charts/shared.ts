"use client";

import { useEffect, useRef, useState } from "react";

/** 取「好看」的刻度間距：1、2、2.5、5 × 10^n */
export const niceStep = (span: number, count: number): number => {
  const raw = span / Math.max(count, 1) || 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * pow;
};

/** 依資料範圍算出對齊刻度的 Y 軸範圍與刻度 */
export const niceDomain = (lo: number, hi: number, count: number, padRatio = 0.08) => {
  const span = hi - lo || Math.abs(hi) * 0.02 || 1;
  const pad = span * padRatio;
  const step = niceStep(span + pad * 2, count);
  // 資料全為非負值（餘額、比例）時，軸不要跑到負數
  const min = Math.max(lo >= 0 ? 0 : -Infinity, Math.floor((lo - pad) / step) * step);
  const max = Math.ceil((hi + pad) / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min, max, ticks };
};

/** 監聽容器寬度，讓 SVG 自適應 */
export function useChartWidth<T extends HTMLElement>(initial = 600, minWidth = 240) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(minWidth, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth]);
  return { ref, width };
}

/** 月份刻度：每個月第一筆資料，太密時跳著標 */
export const monthTicks = (dates: string[], innerW: number, minGap = 64) => {
  const starts = dates
    .map((d, i) => ({ i, ym: d.slice(0, 7) }))
    .filter((d, k, arr) => k === 0 || d.ym !== arr[k - 1].ym)
    .slice(1);
  const every = Math.max(1, Math.ceil(starts.length / Math.max(2, Math.floor(innerW / minGap))));
  return starts.filter((_, k) => k % every === 0).map((s) => ({ i: s.i, label: `${Number(s.ym.slice(5))}月` }));
};

/** 浮動提示框的 left 位置：靠右放不下就翻到左邊 */
export const tooltipLeft = (x: number, width: number, tipW: number) =>
  x + 12 + tipW > width ? Math.max(0, x - 12 - tipW) : x + 12;

export const fmtNum = (n: number, digits = 2) => n.toLocaleString("zh-TW", { maximumFractionDigits: digits });

/** 帶正負號的張數，例：+6,172 張 / −1,149 張 */
export const fmtSignedLots = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(n), 0)} 張`;

/** 大數字縮寫（軸標籤用）：12,345 → 1.2萬 */
export const fmtCompact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e8) return `${fmtNum(n / 1e8, 1)}億`;
  if (a >= 1e4) return `${fmtNum(n / 1e4, 1)}萬`;
  return fmtNum(n, 1);
};
