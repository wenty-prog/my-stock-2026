import type { NextRequest } from "next/server";
import { badRequest, toResponse } from "@/lib/stock/http";
import { getRealtimeQuote } from "@/lib/stock/mis";
import { findStock } from "@/lib/stock/stockList";
import { isValidStockCode } from "@/lib/stock/types";

/** GET /api/twse/realtime?code=2330 → 盤中即時報價與五檔（證交所 MIS，上市／上櫃皆可） */
export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") ?? "2330").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");
  const info = await findStock(code);
  return toResponse(await getRealtimeQuote(code, info?.market ?? null, new Date()));
}
