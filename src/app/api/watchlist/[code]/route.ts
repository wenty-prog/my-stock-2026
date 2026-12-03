import type { NextRequest } from "next/server";
import { toResponse } from "@/lib/stock/http";
import { removeFromWatchlist } from "@/lib/stock/watchlist";

/** DELETE /api/watchlist/2330 → 從追蹤清單移除 */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/watchlist/[code]">) {
  const { code } = await ctx.params;
  return toResponse(await removeFromWatchlist(decodeURIComponent(code)));
}
