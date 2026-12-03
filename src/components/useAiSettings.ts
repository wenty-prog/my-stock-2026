"use client";

import { useCallback, useSyncExternalStore } from "react";

/*
 * BYOK 設定：使用者自己的 OpenAI API Key 與模型，只存在這台裝置瀏覽器的 localStorage，
 * 分析時才以 header 送到本站後端轉呼叫 OpenAI，伺服器不保存。
 */
const STORAGE_KEY = "my-stock:ai-settings";
const CHANGE_EVENT = "ai-settings-change";

export interface IAiSettings {
  apiKey: string;
  model: string;
}

const EMPTY: IAiSettings = { apiKey: "", model: "" };

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
};

/** 回傳原始字串，讓 useSyncExternalStore 能以值比較是否變動 */
const readRaw = (): string => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

const parse = (raw: string): IAiSettings => {
  if (!raw) return EMPTY;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return EMPTY;
    const rec = v as Record<string, unknown>;
    return {
      apiKey: typeof rec.apiKey === "string" ? rec.apiKey : "",
      model: typeof rec.model === "string" ? rec.model : "",
    };
  } catch {
    return EMPTY;
  }
};

const write = (next: IAiSettings | null) => {
  try {
    if (next === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 無痕模式等情況可能無法寫入，忽略
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

/** 讀寫 AI 設定；hydrated 為 false 代表還在伺服器端／尚未讀到 localStorage */
export function useAiSettings() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const settings = raw === null ? EMPTY : parse(raw);

  const save = useCallback((next: IAiSettings) => write({ apiKey: next.apiKey.trim(), model: next.model.trim() }), []);
  const clear = useCallback(() => write(null), []);

  return { settings, hydrated: raw !== null, ready: settings.apiKey !== "" && settings.model !== "", save, clear };
}

/** 顯示用：只露出開頭與結尾幾碼 */
export const maskKey = (key: string): string => (key.length <= 12 ? "••••" : `${key.slice(0, 7)}••••${key.slice(-4)}`);
