/** AI 分析相關型別（前後端共用，不可引用伺服器端套件） */

/** 前端送 OpenAI API Key 用的 header 名稱 */
export const OPENAI_KEY_HEADER = "x-openai-key";

export type Sentiment = "bullish" | "bearish" | "neutral";

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  bullish: "利多",
  bearish: "利空",
  neutral: "中性",
};

/** 送給 AI 的股票資訊摘要（也回傳給前端，讓使用者看到 AI 依據了哪些資料） */
export interface IStockContext {
  code: string;
  name: string;
  market: string;
  industry: string;
  asOf: string;
  price: {
    last: number | null;
    prevClose: number | null;
    changePercent: number | null;
    open: number | null;
    high: number | null;
    low: number | null;
    volumeLots: number | null;
  };
  returns: {
    d5: number | null;
    d20: number | null;
    d60: number | null;
    d250: number | null;
    high52w: number | null;
    low52w: number | null;
  };
  valuation: {
    livePe: number | null;
    pe: number | null;
    pb: number | null;
    dividendYield: number | null;
    eps: number | null;
  };
  institutional: {
    latestDate: string | null;
    latestTotalLots: number | null;
    foreign5dLots: number | null;
    trust5dLots: number | null;
    dealer5dLots: number | null;
    total20dLots: number | null;
  };
  margin: {
    marginBalanceLots: number | null;
    marginChange5dLots: number | null;
    shortBalanceLots: number | null;
    foreignHoldingPct: number | null;
    foreignHoldingChange20dPct: number | null;
  };
  news: { title: string; publishedAt: string }[];
  /** 哪些資料沒取到 */
  missing: string[];
}

/** AI 分析結果 */
export interface IAiAnalysis {
  sentiment: Sentiment;
  /** 0–100 */
  confidence: number;
  summary: string;
  bullishFactors: string[];
  bearishFactors: string[];
  risks: string[];
  model: string;
  generatedAt: string;
  basis: IStockContext;
}

/** OpenAI 可用模型 */
export interface IAiModel {
  id: string;
  created: number;
}

/** OpenAI API Key 格式粗檢（不保證有效，有效性由 OpenAI 判斷） */
export const looksLikeOpenAiKey = (key: string): boolean => /^sk-[A-Za-z0-9_\-]{20,200}$/.test(key.trim());
