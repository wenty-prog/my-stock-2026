"use client";

import { useEffect, useState } from "react";
import { callApi, type LoadState } from "./api";
import type { MarketSession } from "@/lib/stock/types";

export const POLL_OPEN_MS = 5_000;
export const POLL_SLOW_MS = 60_000;

/**
 * 依交易時段決定下次輪詢間隔：
 * - 盤中：每 5 秒
 * - 盤前、盤後等待資料公布：每 60 秒
 * - 盤後資料已公布（final）、18:00 後、週末：停止（回傳 null）
 */
export const nextPollDelay = (session: MarketSession, final: boolean): number | null => {
  if (session === "open") return POLL_OPEN_MS;
  if (session === "pre") return POLL_SLOW_MS;
  if (session === "post") return final ? null : POLL_SLOW_MS;
  return null;
};

export interface IPollingState<T> {
  state: LoadState<T>;
  /** 下次輪詢間隔（毫秒）；null 表示已停止 */
  delay: number | null;
  /** 最後一次取得資料的本機時間 */
  updatedAt: string;
}

/**
 * 自動輪詢 API：getDelay 依回應決定下次間隔，回傳 null 即停止。
 * 分頁隱藏時暫停；失敗時保留上一筆成功資料並以慢速重試。url 為 null 時不輪詢。
 */
export function usePolling<T>(url: string | null, getDelay: (data: T) => number | null): IPollingState<T> {
  const [result, setResult] = useState<IPollingState<T>>({ state: { status: "loading" }, delay: null, updatedAt: "" });

  useEffect(() => {
    if (url === null) return; // 沒有要查的東西（例如追蹤清單是空的）就不輪詢
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const tick = async () => {
      if (document.hidden) {
        timer = setTimeout(tick, POLL_OPEN_MS);
        return;
      }
      const next = await callApi<T>(url);
      if (cancelled) return;
      const delay = next.status === "ok" ? getDelay(next.data) : POLL_SLOW_MS;
      setResult((prev) => ({
        state: next.status === "error" && prev.state.status === "ok" ? prev.state : next,
        delay,
        updatedAt: new Date().toLocaleTimeString("zh-TW", { hour12: false }),
      }));
      if (delay !== null) timer = setTimeout(tick, delay);
    };

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // getDelay 是純函式，只依 url 重新啟動輪詢
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  return result;
}

/** 輪詢狀態的顯示文字 */
export const pollingLabel = (session: MarketSession, delay: number | null, final: boolean): string => {
  if (session === "open") return "盤中即時・每 5 秒更新";
  if (delay !== null && session === "post") return "盤後・等待今日法人資料公布（每 60 秒檢查）";
  if (delay !== null) return "盤前・每 60 秒更新";
  if (final) return "今日盤後資料已公布・停止更新";
  return "非交易時段・停止更新";
};
