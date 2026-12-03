"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { callApi, type LoadState } from "./api";
import AfterHoursPanel from "./AfterHoursPanel";
import AiAnalysisPanel from "./AiAnalysisPanel";
import ChipsPanel from "./ChipsPanel";
import NewsPanel from "./NewsPanel";
import PriceChart from "./PriceChart";
import RealtimeQuote from "./RealtimeQuote";
import WatchButton from "./WatchButton";
import { fmtNum } from "./charts/shared";
import { ErrorNotice, SITE_NAME } from "./ui";
import type { IStockHistory, IStockInfo } from "@/lib/stock/types";

const RANGES = [
  { key: "1M", label: "1 個月", days: 31 },
  { key: "3M", label: "3 個月", days: 92 },
  { key: "6M", label: "6 個月", days: 183 },
  { key: "1Y", label: "1 年", days: 365 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

export default function StockDashboard({ info }: { info: IStockInfo }) {
  const { code } = info;
  const [history, setHistory] = useState<LoadState<IStockHistory>>({ status: "loading" });
  const [range, setRange] = useState<RangeKey>("3M");

  useEffect(() => {
    document.title = `${info.name} ${info.code}｜${SITE_NAME}`;
  }, [info]);

  useEffect(() => {
    const load = async () => setHistory(await callApi<IStockHistory>(`/api/finmind/history?code=${code}&days=365`));
    void load();
  }, [code]);

  const visibleBars = useMemo(() => {
    if (history.status !== "ok") return [];
    const days = RANGES.find((r) => r.key === range)?.days ?? 365;
    const { bars } = history.data;
    if (bars.length === 0) return [];
    // 以最後一個交易日往回推，結果只取決於資料本身
    const last = new Date(`${bars[bars.length - 1].date}T00:00:00Z`);
    const cutoff = new Date(last.getTime() - days * 86_400_000).toISOString().slice(0, 10);
    return bars.filter((b) => b.date >= cutoff);
  }, [history, range]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <nav aria-label="麵包屑" className="flex items-center gap-1.5 text-sm text-[var(--text-tertiary)]">
          <Link href="/" className="transition-colors hover:text-[var(--accent)]">
            儀表板
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[var(--text-secondary)]">
            {info.name} <span className="num">{info.code}</span>
          </span>
        </nav>
        <WatchButton code={code} />
      </div>

      {/* ===== 即時股價（證交所 MIS） ===== */}
      <section className="card card-pad">
        <RealtimeQuote info={info} />
      </section>

      {/* ===== AI 利多／利空分析（使用者自備 OpenAI Key） ===== */}
      <AiAnalysisPanel code={code} name={info.name} />

      {/* ===== 三大法人與本益比（自動輪詢，盤後資料公布即停） ===== */}
      <AfterHoursPanel code={code} />

      {/* ===== 歷史線圖（FinMind） ===== */}
      <section className="card card-pad mt-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Price History</p>
            <h2 className="section-title mt-1">收盤價走勢</h2>
          </div>
          <div role="group" aria-label="時間區間" className="seg">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                aria-pressed={range === r.key}
                type="button"
                className="seg-item"
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {history.status === "loading" && <div className="skeleton h-80 w-full" aria-label="載入歷史資料中" />}
        {history.status === "error" && <ErrorNotice>歷史資料載入失敗：{history.error}</ErrorNotice>}
        {history.status === "ok" && (
          <>
            <PriceChart bars={visibleBars} />
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]">以表格檢視（{visibleBars.length} 筆）</summary>
              <div className="mt-2 max-h-72 overflow-auto">
                <table className="num w-full text-right">
                  <thead className="sticky top-0 bg-[var(--surface-1)] text-xs text-[var(--text-tertiary)]">
                    <tr>
                      <th className="py-1 text-left font-normal">日期</th>
                      <th className="font-normal">開</th>
                      <th className="font-normal">高</th>
                      <th className="font-normal">低</th>
                      <th className="font-normal">收</th>
                      <th className="font-normal">量（張）</th>
                    </tr>
                  </thead>
                  <tbody className="text-[var(--text-primary)]">
                    {[...visibleBars].reverse().map((b) => (
                      <tr key={b.date} className="border-t border-[var(--grid)]">
                        <td className="py-1 text-left">{b.date}</td>
                        <td>{fmtNum(b.open)}</td>
                        <td>{fmtNum(b.high)}</td>
                        <td>{fmtNum(b.low)}</td>
                        <td>{fmtNum(b.close)}</td>
                        <td>{fmtNum(b.volume / 1000, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <p className="meta mt-3">資料來源：FinMind</p>
          </>
        )}
      </section>

      {/* ===== 籌碼面（FinMind） ===== */}
      <ChipsPanel code={code} />

      {/* ===== 相關新聞（Yahoo 股市 RSS） ===== */}
      <NewsPanel code={code} name={info.name} />
    </div>
  );
}
