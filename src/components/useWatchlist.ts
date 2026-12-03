"use client";

import { useCallback, useEffect, useState } from "react";
import { callApi, type LoadState } from "./api";
import type { IWatchlistEntry } from "@/lib/stock/types";

export interface IWatchlistApi {
  state: LoadState<IWatchlistEntry[]>;
  /** 加入；成功回傳 null，失敗回傳錯誤訊息 */
  add: (code: string) => Promise<string | null>;
  /** 移除；成功回傳 null，失敗回傳錯誤訊息 */
  remove: (code: string) => Promise<string | null>;
  has: (code: string) => boolean;
}

/** 追蹤清單（存在 MongoDB，透過 /api/watchlist 讀寫） */
export function useWatchlist(): IWatchlistApi {
  const [state, setState] = useState<LoadState<IWatchlistEntry[]>>({ status: "loading" });

  useEffect(() => {
    const load = async () => setState(await callApi<IWatchlistEntry[]>("/api/watchlist"));
    void load();
  }, []);

  const add = useCallback(async (code: string) => {
    const res = await callApi<IWatchlistEntry>("/api/watchlist", { method: "POST", body: { code } });
    if (res.status !== "ok") return res.status === "error" ? res.error : "加入失敗";
    const entry = res.data;
    setState((prev) =>
      prev.status === "ok" && !prev.data.some((x) => x.code === entry.code)
        ? { status: "ok", data: [...prev.data, entry] }
        : prev,
    );
    return null;
  }, []);

  const remove = useCallback(async (code: string) => {
    const res = await callApi<{ code: string }>(`/api/watchlist/${encodeURIComponent(code)}`, { method: "DELETE" });
    if (res.status !== "ok") return res.status === "error" ? res.error : "移除失敗";
    setState((prev) => (prev.status === "ok" ? { status: "ok", data: prev.data.filter((x) => x.code !== code) } : prev));
    return null;
  }, []);

  const has = useCallback((code: string) => state.status === "ok" && state.data.some((x) => x.code === code), [state]);

  return { state, add, remove, has };
}
