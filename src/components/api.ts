import { isRecord, type ApiResponse } from "@/lib/stock/types";

export type LoadState<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: T };

const isApiResponse = (v: unknown): v is ApiResponse<unknown> => isRecord(v) && typeof v.ok === "boolean";

/** 呼叫我們自己的後端 API（回應格式由後端保證，這裡只檢查外層結構） */
export async function callApi<T>(url: string, init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown; headers?: Record<string, string> }): Promise<LoadState<T>> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      method: init?.method ?? "GET",
      headers: {
        ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const json: unknown = await res.json().catch(() => null);
    if (json === null) return { status: "error", error: `後端發生錯誤（HTTP ${res.status}），請稍後再試` };
    if (!isApiResponse(json)) return { status: "error", error: `API 回應格式錯誤（HTTP ${res.status}）` };
    if (!json.ok) return { status: "error", error: json.error };
    return { status: "ok", data: json.data as T };
  } catch {
    return { status: "error", error: "無法連線到後端 API" };
  }
}
