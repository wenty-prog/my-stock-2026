import type { NextRequest } from "next/server";
import { badRequest, toResponse } from "@/lib/stock/http";
import { getStockList, searchStocks } from "@/lib/stock/stockList";
import { ok } from "@/lib/stock/types";

/** GET /api/stocks/search?q=台積 → 依代號或名稱搜尋上市／上櫃股票（最多 12 筆） */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length > 20) return badRequest("搜尋字串太長");

  const list = await getStockList();
  if (!list.ok) return toResponse(list);
  return toResponse(ok(searchStocks(list.value, q)));
}
