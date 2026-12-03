import { fail, isRecord, ok, type Result } from "@/lib/stock/types";
import { chatJson } from "./openai";
import type { IAiAnalysis, IStockContext, Sentiment } from "./types";

const SYSTEM_PROMPT = `你是台灣股市分析助理。使用者會提供一檔台股目前的資料（JSON），請只根據這些資料判斷「短期（數日到數週）」偏利多、利空或中性，並說明原因。

規則：
- 只能使用提供的資料，不可捏造數字、財報或新聞；資料不足就說明不足，並降低信心分數。
- 原因要具體引用資料中的數值（例如「外資近 5 日買超 12,000 張」）。
- 單位：張＝1,000 股；百分比欄位已是 %。
- 使用繁體中文（台灣用語）。
- 這是資訊整理，不是投資建議，不要叫使用者買進或賣出。

只輸出一個 JSON 物件，格式如下：
{
  "sentiment": "bullish" | "bearish" | "neutral",
  "confidence": 0 到 100 的整數,
  "summary": "一到兩句結論",
  "bullishFactors": ["利多原因", ...],
  "bearishFactors": ["利空原因", ...],
  "risks": ["需要留意的風險或資料限制", ...]
}`;

const SENTIMENTS: readonly Sentiment[] = ["bullish", "bearish", "neutral"];
const isSentiment = (v: unknown): v is Sentiment => typeof v === "string" && (SENTIMENTS as readonly string[]).includes(v);

const toStringList = (v: unknown, max = 6): string[] =>
  Array.isArray(v)
    ? v
        .filter((x): x is string => typeof x === "string" && x.trim() !== "")
        .map((x) => x.trim().slice(0, 300))
        .slice(0, max)
    : [];

/** 驗證 AI 回傳的 JSON，轉成分析結果 */
function parseAnalysis(raw: unknown, model: string, basis: IStockContext): Result<IAiAnalysis> {
  if (!isRecord(raw) || !isSentiment(raw.sentiment) || typeof raw.summary !== "string") {
    return fail("AI 回傳的格式不完整，請再試一次");
  }
  const conf = typeof raw.confidence === "number" ? raw.confidence : Number(raw.confidence);
  return ok({
    sentiment: raw.sentiment,
    confidence: Number.isFinite(conf) ? Math.round(Math.min(100, Math.max(0, conf))) : 50,
    summary: raw.summary.trim().slice(0, 500),
    bullishFactors: toStringList(raw.bullishFactors),
    bearishFactors: toStringList(raw.bearishFactors),
    risks: toStringList(raw.risks, 4),
    model,
    generatedAt: new Date().toISOString(),
    basis,
  });
}

/** 把股票資訊交給 OpenAI，取得利多／利空判斷與原因 */
export async function analyzeStock(key: string, model: string, context: IStockContext): Promise<Result<IAiAnalysis>> {
  const user = `以下是 ${context.name}（${context.code}）目前的資料：\n${JSON.stringify(context, null, 2)}`;
  const raw = await chatJson(key, model, SYSTEM_PROMPT, user);
  if (!raw.ok) return raw;
  return parseAnalysis(raw.value, model, context);
}
