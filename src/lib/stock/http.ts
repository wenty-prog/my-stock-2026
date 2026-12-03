import type { ApiResponse, Result } from "./types";

/** 把 Result 轉成我們 API 的統一 JSON 回應 */
export const toResponse = <T>(result: Result<T>): Response =>
  result.ok
    ? Response.json({ ok: true, data: result.value } satisfies ApiResponse<T>)
    : Response.json({ ok: false, error: result.error } satisfies ApiResponse<T>, { status: result.status });

export const badRequest = (error: string): Response =>
  Response.json({ ok: false, error } satisfies ApiResponse<never>, { status: 400 });

/** 今天往前推 days 天（台北時區），回傳 YYYY-MM-DD */
export const startDateFromDays = (days: number, now: Date): string =>
  new Date(now.getTime() - days * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

/** 解析 days 參數：需為 min～max 的整數 */
export const parseDays = (raw: string | null, fallback: number, max: number): number | null => {
  const n = Number(raw ?? fallback);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};
