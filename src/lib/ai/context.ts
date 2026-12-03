import { getAfterHoursData } from "@/lib/stock/afterHours";
import { getFinMindChips, getFinMindHistory } from "@/lib/stock/finmind";
import { startDateFromDays } from "@/lib/stock/http";
import { getRealtimeQuote } from "@/lib/stock/mis";
import { getYahooNews } from "@/lib/stock/news";
import type { IDailyBar, IStockInfo } from "@/lib/stock/types";
import type { IStockContext } from "./types";

const round = (v: number, digits = 2): number => Math.round(v * 10 ** digits) / 10 ** digits;

/** 最後一根相對 n 根前的報酬率（%） */
const returnOver = (bars: IDailyBar[], n: number): number | null => {
  if (bars.length <= n) return null;
  const last = bars[bars.length - 1].close;
  const base = bars[bars.length - 1 - n].close;
  return base > 0 ? round(((last - base) / base) * 100) : null;
};

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * 蒐集一檔股票目前的資訊，整理成送給 AI 的摘要。
 * 各資料來源個別失敗時仍回傳其他資料，並在 missing 中註明。
 */
export async function buildStockContext(info: IStockInfo, now: Date): Promise<IStockContext> {
  const [rt, ah, hist, chips, news] = await Promise.all([
    getRealtimeQuote(info.code, info.market, now),
    getAfterHoursData(info.code, info.market, now),
    getFinMindHistory(info.code, startDateFromDays(400, now)),
    getFinMindChips(info.code, startDateFromDays(45, now)),
    getYahooNews(info.code, 8),
  ]);

  const missing: string[] = [];
  if (!rt.ok) missing.push("即時報價");
  if (!ah.ok) missing.push("法人與本益比");
  if (!hist.ok) missing.push("歷史股價");
  if (!chips.ok) missing.push("籌碼（融資券、外資持股）");
  if (!news.ok) missing.push("新聞");

  const q = rt.ok ? rt.value : null;
  const bars = hist.ok ? hist.value.bars : [];
  const year = bars.slice(-250);
  const inst = chips.ok ? chips.value.institutional : [];
  const margin = chips.ok ? chips.value.margin : [];
  const holding = chips.ok ? chips.value.foreignHolding : [];
  const last5 = inst.slice(-5);
  const val = ah.ok ? ah.value.valuation : null;
  const latestInst = ah.ok ? ah.value.institutional : null;

  const lastClose = bars.length > 0 ? bars[bars.length - 1].close : null;
  const lastMargin = margin.length > 0 ? margin[margin.length - 1] : null;
  const margin5Ago = margin.length > 5 ? margin[margin.length - 6] : null;
  const lastHolding = holding.length > 0 ? holding[holding.length - 1] : null;
  const holding20Ago = holding.length > 20 ? holding[holding.length - 21] : holding[0] ?? null;

  return {
    code: info.code,
    name: info.name,
    market: info.market === "tpex" ? "上櫃" : "上市",
    industry: info.industry,
    asOf: q ? `${q.date} ${q.time}` : (bars[bars.length - 1]?.date ?? ""),
    price: {
      last: q?.price ?? lastClose,
      prevClose: q?.prevClose ?? null,
      changePercent: q?.changePercent ?? null,
      open: q?.open ?? null,
      high: q?.high ?? null,
      low: q?.low ?? null,
      volumeLots: q?.volume ?? null,
    },
    returns: {
      d5: returnOver(bars, 5),
      d20: returnOver(bars, 20),
      d60: returnOver(bars, 60),
      d250: returnOver(bars, 250),
      high52w: year.length > 0 ? Math.max(...year.map((b) => b.high)) : null,
      low52w: year.length > 0 ? Math.min(...year.map((b) => b.low)) : null,
    },
    valuation: {
      livePe: val?.livePe ?? null,
      pe: val?.pe ?? null,
      pb: val?.pb ?? null,
      dividendYield: val?.dividendYield ?? null,
      eps: val?.eps ?? null,
    },
    institutional: {
      latestDate: latestInst?.date ?? inst[inst.length - 1]?.date ?? null,
      latestTotalLots: latestInst?.total ?? inst[inst.length - 1]?.total ?? null,
      foreign5dLots: last5.length > 0 ? sum(last5.map((d) => d.foreign)) : null,
      trust5dLots: last5.length > 0 ? sum(last5.map((d) => d.trust)) : null,
      dealer5dLots: last5.length > 0 ? sum(last5.map((d) => d.dealer)) : null,
      total20dLots: inst.length > 0 ? sum(inst.slice(-20).map((d) => d.total)) : null,
    },
    margin: {
      marginBalanceLots: lastMargin?.marginBalance ?? null,
      marginChange5dLots: lastMargin && margin5Ago ? lastMargin.marginBalance - margin5Ago.marginBalance : null,
      shortBalanceLots: lastMargin?.shortBalance ?? null,
      foreignHoldingPct: lastHolding?.ratio ?? null,
      foreignHoldingChange20dPct:
        lastHolding && holding20Ago ? round(lastHolding.ratio - holding20Ago.ratio) : null,
    },
    news: news.ok ? news.value.map((n) => ({ title: n.title, publishedAt: n.publishedAt })) : [],
    missing,
  };
}
