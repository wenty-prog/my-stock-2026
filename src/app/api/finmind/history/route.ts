import type { NextRequest } from "next/server";
import { getFinMindHistory } from "@/lib/stock/finmind";
import { badRequest, parseDays, startDateFromDays, toResponse } from "@/lib/stock/http";
import { isValidStockCode } from "@/lib/stock/types";

const MAX_DAYS = 365 * 5;

/** GET /api/finmind/history?code=2330&days=365 → 歷史日 K（FinMind） */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = (params.get("code") ?? "2330").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");

  const days = parseDays(params.get("days"), 365, MAX_DAYS);
  if (days === null) return badRequest(`days 必須是 1 ~ ${MAX_DAYS} 的整數`);

  return toResponse(await getFinMindHistory(code, startDateFromDays(days, new Date())));
}
