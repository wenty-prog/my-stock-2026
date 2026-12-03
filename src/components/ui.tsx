import type { ReactNode } from "react";
import { fmtNum } from "./charts/shared";

/** 網站名稱 */
export const SITE_NAME = "我的股票摘要站";

/** 品牌標誌：圓角方塊內的上升走勢線 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="brand-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f6bff" />
          <stop offset="1" stopColor="#1fa2ff" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#brand-bg)" />
      <path
        d="M7 21.5 12.5 15.5 16.5 18.5 24.5 10"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24.5" cy="10" r="2.2" fill="#fff" />
    </svg>
  );
}

/** 區塊標題：英文小標 + 中文標題，右側可放操作或說明 */
export function SectionHeader({ eyebrow, title, right }: { eyebrow: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="section-title mt-1">{title}</h2>
      </div>
      {right}
    </div>
  );
}

/** 漲跌標籤：▲ 5（0.22%），有底色；漲紅跌綠並附箭頭，不只靠顏色 */
export function ChangeBadge({
  change,
  percent,
  size = "md",
}: {
  change: number | null;
  percent: number | null;
  size?: "sm" | "md" | "lg";
}) {
  if (change === null || percent === null) return null;
  const cls = change > 0 ? "chg-up" : change < 0 ? "chg-down" : "chg-flat";
  const arrow = change > 0 ? "▲" : change < 0 ? "▼" : "－";
  const text = size === "lg" ? "text-base px-2.5 py-1" : size === "sm" ? "text-xs" : "text-sm";
  return (
    <span className={`chg ${cls} ${text}`}>
      <span aria-hidden="true" className="text-[0.7em]">
        {arrow}
      </span>
      <span className="sr-only">{change > 0 ? "上漲" : change < 0 ? "下跌" : "平盤"}</span>
      {fmtNum(Math.abs(change))}
      <span className="opacity-80">({fmtNum(Math.abs(percent))}%)</span>
    </span>
  );
}

/** 錯誤提示 */
export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice-error">
      {children}
    </p>
  );
}

/** 小數據格：標籤 + 數值 */
export function StatTile({ label, children, className = "" }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`tile ${className}`}>
      <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
      <dd className="num mt-1 font-semibold text-[var(--text-primary)]">{children}</dd>
    </div>
  );
}
