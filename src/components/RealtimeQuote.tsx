"use client";

import { useEffect, useState } from "react";
import { callApi, type LoadState } from "./api";
import { fmtNum } from "./charts/shared";
import StatusPill from "./StatusPill";
import { ChangeBadge, ErrorNotice } from "./ui";
import type { IOrderLevel, IRealtimeQuote, IStockInfo, IStockQuote } from "@/lib/stock/types";

const POLL_OPEN_MS = 5_000; // 盤中每 5 秒
const POLL_CLOSED_MS = 60_000; // 盤後每 60 秒

/** 與昨收比較的價格顏色（五檔、開高低用） */
const priceColor = (p: number | null, prev: number) =>
  p === null || p === prev ? "text-[var(--text-primary)]" : p > prev ? "text-[var(--up)]" : "text-[var(--down)]";

export default function RealtimeQuote({ info }: { info: IStockInfo }) {
  const { code } = info;
  const [state, setState] = useState<LoadState<IRealtimeQuote>>({ status: "loading" });
  const [fallback, setFallback] = useState<IStockQuote | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string>("");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const tick = async () => {
      if (document.hidden) {
        timer = setTimeout(tick, POLL_OPEN_MS);
        return;
      }
      const next = await callApi<IRealtimeQuote>(`/api/twse/realtime?code=${code}`);
      if (cancelled) return;

      if (next.status === "ok") {
        setFallback(null);
        // 這一刻剛好沒成交（price = null）時，沿用上一筆成交價
        setState((prev) =>
          next.data.price === null && prev.status === "ok" && prev.data.price !== null
            ? { status: "ok", data: { ...next.data, price: prev.data.price, change: prev.data.change, changePercent: prev.data.changePercent } }
            : next,
        );
      } else {
        setState((prev) => (prev.status === "ok" ? prev : next));
        // 即時來源失敗時改抓 TWSE OpenAPI 收盤資料當備援
        const daily = await callApi<IStockQuote>(`/api/twse/quote?code=${code}`);
        if (!cancelled && daily.status === "ok") setFallback(daily.data);
      }
      setFetchedAt(new Date().toLocaleTimeString("zh-TW", { hour12: false }));
      const open = next.status === "ok" && next.data.marketOpen;
      timer = setTimeout(tick, open ? POLL_OPEN_MS : POLL_CLOSED_MS);
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [code]);

  if (state.status === "loading") {
    return (
      <div className="space-y-4" aria-label="載入即時報價中">
        <div className="skeleton h-7 w-48" />
        <div className="skeleton h-14 w-64" />
        <div className="skeleton h-24 w-full" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="space-y-3">
        <ErrorNotice>即時報價載入失敗：{state.error}</ErrorNotice>
        {fallback && (
          <p className="text-sm text-[var(--text-secondary)]">
            備援（TWSE OpenAPI {fallback.date} 收盤）：{fallback.name} <span className="num font-semibold">{fmtNum(fallback.close)}</span>
          </p>
        )}
      </div>
    );
  }

  const q = state.data;
  const marketLabel = info.market === "tpex" ? "上櫃" : "上市";

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Realtime Quote</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)]">{q.name}</h1>
            <span className="num text-base font-medium text-[var(--text-secondary)]">
              {q.code}.{info.market === "tpex" ? "TWO" : "TW"}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[marketLabel, ...info.industry.split("、")].map((t) => (
              <span key={t} className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                {t}
              </span>
            ))}
          </div>
        </div>
        <StatusPill live={q.marketOpen} text={q.marketOpen ? "盤中即時・每 5 秒更新" : "非交易時段"} />
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-x-4 gap-y-2">
        <span className="num text-5xl font-bold leading-none text-[var(--text-primary)] sm:text-6xl">
          {q.price !== null ? fmtNum(q.price) : "—"}
        </span>
        <ChangeBadge change={q.change} percent={q.changePercent} size="lg" />
      </div>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_320px]">
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-4 lg:content-start">
          {(
            [
              ["開盤", q.open, true],
              ["最高", q.high, true],
              ["最低", q.low, true],
              ["昨收", q.prevClose, false],
              ["漲停", q.limitUp, true],
              ["跌停", q.limitDown, true],
            ] as const
          ).map(([k, v, colored]) => (
            <div key={k} className="tile">
              <dt className="text-xs text-[var(--text-secondary)]">{k}</dt>
              <dd className={`num mt-1 font-semibold ${colored ? priceColor(v, q.prevClose) : "text-[var(--text-primary)]"}`}>
                {v !== null ? fmtNum(v) : "—"}
              </dd>
            </div>
          ))}
          <div className="tile col-span-2">
            <dt className="text-xs text-[var(--text-secondary)]">成交量</dt>
            <dd className="num mt-1 font-semibold text-[var(--text-primary)]">{fmtNum(q.volume, 0)} 張</dd>
          </div>
        </dl>
        <OrderBook bids={q.bids} asks={q.asks} prevClose={q.prevClose} />
      </div>

      <p className="meta mt-5">
        {q.date} {q.time} 成交・本機 {fetchedAt} 取得・資料來源：證交所 MIS
      </p>
    </div>
  );
}

/** 五檔買賣：價格依昨收上色，量以細長條表示相對大小 */
function OrderBook({ bids, asks, prevClose }: { bids: IOrderLevel[]; asks: IOrderLevel[]; prevClose: number }) {
  if (bids.length === 0 && asks.length === 0) return null;
  const maxVol = Math.max(1, ...bids.map((b) => b.volume), ...asks.map((a) => a.volume));
  const rows = Array.from({ length: 5 }, (_, i) => ({ bid: bids[i], ask: asks[i] }));

  return (
    <div className="rounded-xl border border-[var(--border)] p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-[var(--text-primary)]">最佳五檔</span>
        <span className="meta">單位：張</span>
      </div>
      <table className="num w-full text-sm" aria-label="最佳五檔買賣">
        <thead className="text-[0.6875rem] text-[var(--text-tertiary)]">
          <tr>
            <th className="px-1 pb-1.5 text-left font-medium">買量</th>
            <th className="px-1 pb-1.5 text-right font-medium">買價</th>
            <th className="px-1 pb-1.5 pl-3 text-left font-medium">賣價</th>
            <th className="px-1 pb-1.5 text-right font-medium">賣量</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ bid, ask }, i) => (
            <tr key={i}>
              <td className="relative px-1 py-1 text-left text-[var(--text-primary)]">
                {bid && (
                  <span
                    className="absolute inset-y-0.5 right-0 rounded-l-md bg-[var(--up-soft)]"
                    style={{ width: `${(bid.volume / maxVol) * 100}%` }}
                  />
                )}
                <span className="relative">{bid ? fmtNum(bid.volume, 0) : ""}</span>
              </td>
              <td className={`px-1 py-1 text-right font-semibold ${bid ? priceColor(bid.price, prevClose) : ""}`}>
                {bid ? fmtNum(bid.price) : ""}
              </td>
              <td className={`px-1 py-1 pl-3 text-left font-semibold ${ask ? priceColor(ask.price, prevClose) : ""}`}>
                {ask ? fmtNum(ask.price) : ""}
              </td>
              <td className="relative px-1 py-1 text-right text-[var(--text-primary)]">
                {ask && (
                  <span
                    className="absolute inset-y-0.5 left-0 rounded-r-md bg-[var(--down-soft)]"
                    style={{ width: `${(ask.volume / maxVol) * 100}%` }}
                  />
                )}
                <span className="relative">{ask ? fmtNum(ask.volume, 0) : ""}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
