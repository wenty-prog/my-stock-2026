import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE, fetchErrorDetail } from "./cache";
import {
  fail,
  isRecord,
  ok,
  type IDailyBar,
  type IForeignHoldingDay,
  type IInstitutionalDay,
  type IMarginDay,
  type IStockChips,
  type IStockHistory,
  type Result,
} from "./types";

const FINMIND_API = "https://api.finmindtrade.com/api/v4/data";

/**
 * 呼叫 FinMind v4 data API，回傳原始 data 陣列（未驗證欄位）。
 * 若有設定 FINMIND_TOKEN 環境變數就自動帶上（免費會員每小時 600 次）。
 */
export async function fetchDataset(dataset: string, code?: string, startDate?: string): Promise<Result<unknown[]>> {
  const url = new URL(FINMIND_API);
  url.searchParams.set("dataset", dataset);
  if (code) url.searchParams.set("data_id", code);
  if (startDate) url.searchParams.set("start_date", startDate);

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = process.env.FINMIND_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch (e: unknown) {
    return fail(`無法連線到 FinMind（${dataset}）（${fetchErrorDetail(e)}）`);
  }

  const json: unknown = await res.json().catch(() => null);
  if (!isRecord(json)) return fail(`FinMind ${dataset} 回應 HTTP ${res.status}`);
  if (json.status !== 200 || !Array.isArray(json.data)) {
    const msg = typeof json.msg === "string" ? json.msg : "未知錯誤";
    return fail(`FinMind ${dataset} 錯誤：${msg}`);
  }
  return ok(json.data);
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";

/* ------------------------------------------------------------------ */
/* 歷史股價                                                            */
/* ------------------------------------------------------------------ */

interface IFinMindPriceRow {
  date: string;
  Trading_Volume: number;
  open: number;
  max: number;
  min: number;
  close: number;
}

const isPriceRow = (v: unknown): v is IFinMindPriceRow =>
  isRecord(v) &&
  isStr(v.date) &&
  isNum(v.Trading_Volume) &&
  isNum(v.open) &&
  isNum(v.max) &&
  isNum(v.min) &&
  isNum(v.close);

/** 個股歷史日 K（TaiwanStockPrice） */
export async function getFinMindHistory(code: string, startDate: string): Promise<Result<IStockHistory>> {
  "use cache";
  const load = async (): Promise<Result<IStockHistory>> => {
    const raw = await fetchDataset("TaiwanStockPrice", code, startDate);
    if (!raw.ok) return raw;

    const bars: IDailyBar[] = raw.value.filter(isPriceRow).map((r) => ({
      date: r.date,
      open: r.open,
      high: r.max,
      low: r.min,
      close: r.close,
      volume: r.Trading_Volume,
    }));
    if (bars.length === 0) return fail(`FinMind 查無 ${code} 的歷史資料`, 404);

    return ok({ code, startDate, bars, source: "FinMind" });
  };
  const result = await load();
  if (result.ok) cacheLife("hours");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

/* ------------------------------------------------------------------ */
/* 籌碼面                                                              */
/* ------------------------------------------------------------------ */

interface IInstitutionalRow {
  date: string;
  name: string;
  buy: number;
  sell: number;
}
const isInstitutionalRow = (v: unknown): v is IInstitutionalRow =>
  isRecord(v) && isStr(v.date) && isStr(v.name) && isNum(v.buy) && isNum(v.sell);

/** FinMind 法人名稱 → 我們的三大類 */
const INSTITUTION_GROUP: Record<string, "foreign" | "trust" | "dealer"> = {
  Foreign_Investor: "foreign",
  Foreign_Dealer_Self: "foreign",
  Investment_Trust: "trust",
  Dealer_self: "dealer",
  Dealer_Hedging: "dealer",
};

/** 三大法人買賣超：股數 → 張，並依日期彙總 */
const toInstitutional = (rows: unknown[]): IInstitutionalDay[] => {
  const byDate = new Map<string, IInstitutionalDay>();
  for (const r of rows) {
    if (!isInstitutionalRow(r)) continue;
    const group = INSTITUTION_GROUP[r.name];
    if (!group) continue;
    const day = byDate.get(r.date) ?? { date: r.date, foreign: 0, trust: 0, dealer: 0, total: 0 };
    const net = (r.buy - r.sell) / 1000;
    day[group] += net;
    day.total += net;
    byDate.set(r.date, day);
  }
  const round = (n: number) => Math.round(n);
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, foreign: round(d.foreign), trust: round(d.trust), dealer: round(d.dealer), total: round(d.total) }));
};

interface IMarginRow {
  date: string;
  MarginPurchaseTodayBalance: number;
  ShortSaleTodayBalance: number;
}
const isMarginRow = (v: unknown): v is IMarginRow =>
  isRecord(v) && isStr(v.date) && isNum(v.MarginPurchaseTodayBalance) && isNum(v.ShortSaleTodayBalance);

/** 融資融券餘額（FinMind 此資料集單位已是張） */
const toMargin = (rows: unknown[]): IMarginDay[] =>
  rows.filter(isMarginRow).map((r) => ({
    date: r.date,
    marginBalance: r.MarginPurchaseTodayBalance,
    shortBalance: r.ShortSaleTodayBalance,
  }));

interface IShareholdingRow {
  date: string;
  ForeignInvestmentSharesRatio: number;
}
const isShareholdingRow = (v: unknown): v is IShareholdingRow =>
  isRecord(v) && isStr(v.date) && isNum(v.ForeignInvestmentSharesRatio);

const toForeignHolding = (rows: unknown[]): IForeignHoldingDay[] =>
  rows.filter(isShareholdingRow).map((r) => ({ date: r.date, ratio: r.ForeignInvestmentSharesRatio }));

/**
 * 籌碼面：三大法人買賣超、融資融券餘額、外資持股比例。
 * 三個資料集平行抓取；單一資料集失敗只記在 warnings，不讓整支 API 失敗。
 */
export async function getFinMindChips(code: string, startDate: string): Promise<Result<IStockChips>> {
  "use cache";
  const load = async (): Promise<Result<IStockChips>> => {
    const [inst, margin, holding] = await Promise.all([
      fetchDataset("TaiwanStockInstitutionalInvestorsBuySell", code, startDate),
      fetchDataset("TaiwanStockMarginPurchaseShortSale", code, startDate),
      fetchDataset("TaiwanStockShareholding", code, startDate),
    ]);

    const warnings = [inst, margin, holding].flatMap((r) => (r.ok ? [] : [r.error]));
    if (warnings.length === 3) return fail(warnings.join("；"));

    return ok({
      code,
      startDate,
      institutional: inst.ok ? toInstitutional(inst.value) : [],
      margin: margin.ok ? toMargin(margin.value) : [],
      foreignHolding: holding.ok ? toForeignHolding(holding.value) : [],
      warnings,
      source: "FinMind",
    });
  };
  const result = await load();
  // 部分資料集失敗（warnings）也只短暫快取，讓失敗的部分能盡快重試
  if (result.ok && result.value.warnings.length === 0) cacheLife("hours");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}
