import type { NextRequest } from "next/server";
import { getFinMindChips } from "@/lib/stock/finmind";
import { badRequest, parseDays, startDateFromDays, toResponse } from "@/lib/stock/http";
import { isValidStockCode } from "@/lib/stock/types";

const MAX_DAYS = 365;

/** GET /api/finmind/chips?code=2330&days=92 → 三大法人、融資融券、外資持股（FinMind） */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = (params.get("code") ?? "2330").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");

  const days = parseDays(params.get("days"), 92, MAX_DAYS);
  if (days === null) return badRequest(`days 必須是 1 ~ ${MAX_DAYS} 的整數`);

  return toResponse(await getFinMindChips(code, startDateFromDays(days, new Date())));
}
