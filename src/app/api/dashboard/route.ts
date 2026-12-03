import type { NextRequest } from "next/server";
import { getAfterHoursData } from "@/lib/stock/afterHours";
import { badRequest, toResponse } from "@/lib/stock/http";
import { getRealtimeQuote, getTaipeiSession, taipeiToday } from "@/lib/stock/mis";
import { findStock } from "@/lib/stock/stockList";
import { isValidStockCode, ok, type IDashboardItem } from "@/lib/stock/types";
import { MAX_WATCHLIST } from "@/lib/stock/constants";

/**
 * GET /api/dashboard?codes=2330,2317,2454
 * → 多檔股票一次回傳：即時報價（MIS）＋三大法人＋本益比（證交所／櫃買）。codes 由前端依追蹤清單帶入。
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("codes") ?? "";
  const codes = [...new Set(raw.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean))];

  if (codes.length === 0 || codes.length > MAX_WATCHLIST) {
    return badRequest(`codes 需為 1 ~ ${MAX_WATCHLIST} 檔股票`);
  }
  const invalid = codes.find((c) => !isValidStockCode(c));
  if (invalid) return badRequest(`股票代號格式錯誤：${invalid}`);

  const now = new Date();
  const items = await Promise.all(
    codes.map(async (code): Promise<IDashboardItem | null> => {
      const info = await findStock(code);
      if (!info) return null;
      const [rt, ah] = await Promise.all([
        getRealtimeQuote(code, info.market, now),
        getAfterHoursData(code, info.market, now),
      ]);
      return {
        info,
        realtime: rt.ok ? rt.value : null,
        afterHours: ah.ok ? ah.value : null,
        errors: [...(rt.ok ? [] : [rt.error]), ...(ah.ok ? ah.value.warnings : [ah.error])],
      };
    }),
  );
  const found = items.filter((x): x is IDashboardItem => x !== null);

  return toResponse(
    ok({
      today: taipeiToday(now),
      session: getTaipeiSession(now),
      items: found,
      allFinal: found.length > 0 && found.every((x) => x.afterHours?.finalForToday === true),
    }),
  );
}
