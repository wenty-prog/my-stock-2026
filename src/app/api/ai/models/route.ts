import { connection, type NextRequest } from "next/server";
import { readUserKey, missingKeyResponse } from "@/lib/ai/http";
import { listChatModels } from "@/lib/ai/openai";
import { toResponse } from "@/lib/stock/http";

/**
 * GET /api/ai/models（header: x-openai-key）
 * → 用使用者的 Key 向 OpenAI 查詢可用的文字模型；同時用來驗證 Key 是否有效。
 */
export async function GET(request: NextRequest) {
  await connection();
  const key = readUserKey(request.headers);
  if (!key) return missingKeyResponse();
  return toResponse(await listChatModels(key));
}
