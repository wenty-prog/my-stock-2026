import type { NextRequest } from "next/server";
import { badRequest, toResponse } from "@/lib/stock/http";
import { getYahooNews } from "@/lib/stock/news";
import { isValidStockCode } from "@/lib/stock/types";

/** GET /api/news?code=2330 → 個股相關新聞（Yahoo 股市 RSS，最多 20 則） */
export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");
  return toResponse(await getYahooNews(code));
}
