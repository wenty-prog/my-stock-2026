import { connection, type NextRequest } from "next/server";
import { badRequest, toResponse } from "@/lib/stock/http";
import { isRecord } from "@/lib/stock/types";
import { addToWatchlist, listWatchlist } from "@/lib/stock/watchlist";

/** GET /api/watchlist → 我的追蹤清單（MongoDB） */
export async function GET() {
  await connection(); // 讀資料庫，每次請求都要即時執行，不可在 build 時預先產生
  return toResponse(await listWatchlist());
}

/** POST /api/watchlist  body: { "code": "2330" } → 加入追蹤清單 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body) || typeof body.code !== "string") return badRequest("請提供 { code: 股票代號 }");

  const result = await addToWatchlist(body.code);
  if (!result.ok) return toResponse(result);
  return Response.json({ ok: true, data: result.value }, { status: 201 });
}
