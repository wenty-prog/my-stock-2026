import type { NextRequest } from "next/server";
import { getAfterHoursData } from "@/lib/stock/afterHours";
import { badRequest, toResponse } from "@/lib/stock/http";
import { findStock } from "@/lib/stock/stockList";
import { fail, isValidStockCode } from "@/lib/stock/types";

/**
 * GET /api/stocks/after-hours?code=2330
 * → 最新三大法人買賣超＋本益比／殖利率／股價淨值比＋即時本益比（證交所／櫃買公開資料，免 token）
 */
export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") ?? "2330").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");

  const info = await findStock(code);
  if (!info) return toResponse(fail(`找不到股票代號 ${code}`, 404));
  return toResponse(await getAfterHoursData(code, info.market, new Date()));
}
