"use client";

import { useChartWidth } from "./shared";

interface ISparklineProps {
  values: number[];
  label: string;
  height?: number;
}

/** 迷你走勢線：無座標軸，只看趨勢；最後一點加圓點 */
export default function Sparkline({ values, label, height = 44 }: ISparklineProps) {
  const { ref, width } = useChartWidth<HTMLDivElement>(200, 80);
  const pad = 4;

  if (values.length < 2) return <div ref={ref} style={{ height }} />;

  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const xAt = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const yAt = (v: number) => pad + (1 - (v - lo) / (hi - lo || 1)) * (height - pad * 2);
  const d = values.map((v, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join("");
  const lastX = xAt(values.length - 1);
  const lastY = yAt(values[values.length - 1]);

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={label} className="block">
        <path d={d} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={lastX} cy={lastY} r={3.5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
      </svg>
    </div>
  );
}
