import type { NextRequest } from "next/server";
import { badRequest, toResponse } from "@/lib/stock/http";
import { getTwseQuote } from "@/lib/stock/twse";
import { isValidStockCode } from "@/lib/stock/types";

/** GET /api/twse/quote?code=2330 → 最近交易日收盤報價（TWSE OpenAPI） */
export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") ?? "2330").trim().toUpperCase();
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");
  return toResponse(await getTwseQuote(code));
}
