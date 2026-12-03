import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE, fetchErrorDetail } from "./cache";
import { fail, isRecord, ok, type IStockQuote, type Result } from "./types";

const TWSE_STOCK_DAY_ALL = "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL";

/** TWSE OpenAPI 原始欄位（全部是字串） */
interface ITwseDayRow {
  Date: string;
  Code: string;
  Name: string;
  TradeVolume: string;
  OpeningPrice: string;
  HighestPrice: string;
  LowestPrice: string;
  ClosingPrice: string;
  Change: string;
}

const ROW_KEYS = [
  "Date",
  "Code",
  "Name",
  "TradeVolume",
  "OpeningPrice",
  "HighestPrice",
  "LowestPrice",
  "ClosingPrice",
  "Change",
] as const;

const isTwseDayRow = (v: unknown): v is ITwseDayRow =>
  isRecord(v) && ROW_KEYS.every((k) => typeof v[k] === "string");

/** "40,249,937" / "2,270.00" → number；空字串或 "--" → NaN */
const toNumber = (s: string): number => Number(s.replace(/,/g, "").trim() || NaN);

/** 民國年 "1151201" → "2026-12-01" */
const rocToIso = (roc: string): string => {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(roc.trim());
  if (!m) return roc;
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
};

/**
 * 抓上市股票最近交易日的收盤資料。
 * STOCK_DAY_ALL 一次回傳所有上市股票，所以用 'use cache' 快取 1 小時以內，避免一直打證交所。
 */
export async function getTwseQuote(code: string): Promise<Result<IStockQuote>> {
  "use cache";
  const load = async (): Promise<Result<IStockQuote>> => {
    let res: Response;
    try {
      res = await fetch(TWSE_STOCK_DAY_ALL, { headers: { Accept: "application/json" } });
    } catch (e: unknown) {
      return fail(`無法連線到 TWSE OpenAPI（${fetchErrorDetail(e)}）`);
    }
    if (!res.ok) return fail(`TWSE OpenAPI 回應 HTTP ${res.status}`);

    const json: unknown = await res.json();
    if (!Array.isArray(json)) return fail("TWSE OpenAPI 回傳格式不符");

    const row = json.find((r): r is ITwseDayRow => isTwseDayRow(r) && r.Code.trim() === code);
    if (!row) return fail(`TWSE 查無上市股票代號 ${code}`, 404);

    const close = toNumber(row.ClosingPrice);
    const change = toNumber(row.Change);
    const prevClose = close - change;

    return ok({
      code: row.Code.trim(),
      name: row.Name.trim(),
      date: rocToIso(row.Date),
      open: toNumber(row.OpeningPrice),
      high: toNumber(row.HighestPrice),
      low: toNumber(row.LowestPrice),
      close,
      change,
      changePercent: prevClose > 0 ? Math.round((change / prevClose) * 10000) / 100 : 0,
      volume: toNumber(row.TradeVolume),
      source: "TWSE OpenAPI",
    });
  };
  const result = await load();
  if (result.ok) cacheLife("minutes");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}
