import { connection, type NextRequest } from "next/server";
import { analyzeStock } from "@/lib/ai/analyze";
import { buildStockContext } from "@/lib/ai/context";
import { isValidModelId, missingKeyResponse, readUserKey } from "@/lib/ai/http";
import { badRequest, toResponse } from "@/lib/stock/http";
import { findStock } from "@/lib/stock/stockList";
import { fail, isRecord, isValidStockCode } from "@/lib/stock/types";

/**
 * POST /api/ai/analyze（header: x-openai-key；body: { code, model }）
 * → 後端蒐集該股目前的即時價、法人、本益比、籌碼、新聞，交給 OpenAI 判斷利多／利空與原因。
 * 使用者的 API Key 只用於這次呼叫，不儲存、不記錄。
 */
export async function POST(request: NextRequest) {
  await connection();
  const key = readUserKey(request.headers);
  if (!key) return missingKeyResponse();

  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body)) return badRequest("請求內容需為 JSON");
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (!isValidStockCode(code)) return badRequest("股票代號格式錯誤");
  if (!isValidModelId(model)) return badRequest("請先到「設定」選擇模型");

  const info = await findStock(code);
  if (!info) return toResponse(fail(`找不到股票代號 ${code}`, 404));

  const context = await buildStockContext(info, new Date());
  if (context.price.last === null) return toResponse(fail("取不到這檔股票的價格資料，暫時無法分析", 502));
  return toResponse(await analyzeStock(key, model, context));
}
