import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE, fetchErrorDetail } from "./cache";
import { fail, isRecord, ok, type IOrderLevel, type IRealtimeQuote, type Market, type MarketSession, type Result } from "./types";

/**
 * 證交所「基本市況報導」(MIS) 即時報價：非官方文件化介面、免 token。
 * 上市用 tse_xxxx.tw，上櫃用 otc_xxxx.tw。
 */
const MIS_API = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp";

/*
 * MIS 回傳欄位（只列用到的，全部是字串）：
  c: string; // 代號
  n: string; // 名稱
  d: string; // 日期 YYYYMMDD
  t: string; // 最後成交時間
  z: string; // 最新成交價（"-" 表示此刻無成交）
  y: string; // 昨收
  o: string; // 開
  h: string; // 高
  l: string; // 低
  v: string; // 累積成交量（張）
  u: string; // 漲停
  w: string; // 跌停
  a: string; // 五檔賣價 "p1_p2_..._"
  f: string; // 五檔賣量
  b: string; // 五檔買價
  g: string; // 五檔買量
 */

const MIS_KEYS = ["c", "n", "d", "t", "y", "v", "u", "w"] as const;
const isMisRow = (v: unknown): v is Record<string, unknown> =>
  isRecord(v) && MIS_KEYS.every((k) => typeof v[k] === "string");

const str = (row: Record<string, unknown>, k: string): string => {
  const v = row[k];
  return typeof v === "string" ? v : "";
};

/** "2315.0000" → 2315；"-"、空字串 → null */
const num = (s: string): number | null => {
  const n = Number(s);
  return s.trim() === "" || s.trim() === "-" || !Number.isFinite(n) ? null : n;
};

/** 五檔字串 "2320.0000_2325.0000_..._" + "736_543_..._" → [{price, volume}] */
const toLevels = (prices: string, vols: string): IOrderLevel[] => {
  const ps = prices.split("_").filter(Boolean);
  const vs = vols.split("_").filter(Boolean);
  return ps
    .map((p, i) => ({ price: num(p), volume: num(vs[i] ?? "") ?? 0 }))
    .filter((x): x is IOrderLevel => x.price !== null && x.price > 0);
};

/** 台北時間的交易時段（未考慮國定假日），定義見 MarketSession */
export const getTaipeiSession = (now: Date): MarketSession => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  if (get("weekday") === "Sat" || get("weekday") === "Sun") return "closed";
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  if (minutes < 9 * 60) return "pre";
  if (minutes <= 13 * 60 + 35) return "open";
  if (minutes < 18 * 60) return "post";
  return "closed";
};

export const isTaipeiMarketOpen = (now: Date): boolean => getTaipeiSession(now) === "open";

/** 台北今天 YYYY-MM-DD */
export const taipeiToday = (now: Date): string => now.toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

/** MIS 的市場前綴：上市 tse、上櫃 otc */
const MIS_PREFIX: Record<Market, string> = { twse: "tse", tpex: "otc" };

/**
 * 抓 MIS 原始資料，快取數秒避免頻繁打證交所（被擋 IP）。
 * 不知道市場時同時查上市與上櫃，取代號相符的那一筆。
 */
async function fetchMisRow(code: string, market: Market | null): Promise<Result<Record<string, unknown>>> {
  "use cache";
  const load = async (): Promise<Result<Record<string, unknown>>> => {
    const channels = market ? [market] : (["twse", "tpex"] as const);
    const url = new URL(MIS_API);
    url.searchParams.set("ex_ch", channels.map((m) => `${MIS_PREFIX[m]}_${code}.tw`).join("|"));
    url.searchParams.set("json", "1");
    url.searchParams.set("delay", "0");

    let res: Response;
    try {
      res = await fetch(url, { headers: { Accept: "application/json" } });
    } catch (e: unknown) {
      return fail(`無法連線到證交所 MIS（${fetchErrorDetail(e)}）`);
    }
    if (!res.ok) return fail(`證交所 MIS 回應 HTTP ${res.status}`);

    const json: unknown = await res.json().catch(() => null);
    if (!isRecord(json) || !Array.isArray(json.msgArray)) return fail("證交所 MIS 回傳格式不符");

    const row = json.msgArray.find((r: unknown) => isMisRow(r) && r.c === code);
    if (!isMisRow(row)) return fail(`MIS 查無股票代號 ${code}`, 404);
    return ok(row);
  };
  const result = await load();
  if (result.ok) cacheLife("seconds");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

export async function getRealtimeQuote(code: string, market: Market | null, now: Date): Promise<Result<IRealtimeQuote>> {
  const raw = await fetchMisRow(code, market);
  if (!raw.ok) return raw;
  const r = raw.value;

  const prevClose = num(str(r, "y")) ?? 0;
  const price = num(str(r, "z"));
  const change = price !== null && prevClose > 0 ? Math.round((price - prevClose) * 100) / 100 : null;
  const d = str(r, "d");

  return ok({
    code: str(r, "c"),
    name: str(r, "n"),
    market: str(r, "ex") === "otc" ? "tpex" : "twse",
    date: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d,
    time: str(r, "t"),
    price,
    prevClose,
    open: num(str(r, "o")),
    high: num(str(r, "h")),
    low: num(str(r, "l")),
    change,
    changePercent: change !== null && prevClose > 0 ? Math.round((change / prevClose) * 10000) / 100 : null,
    volume: num(str(r, "v")) ?? 0,
    limitUp: num(str(r, "u")) ?? 0,
    limitDown: num(str(r, "w")) ?? 0,
    asks: toLevels(str(r, "a"), str(r, "f")),
    bids: toLevels(str(r, "b"), str(r, "g")),
    marketOpen: isTaipeiMarketOpen(now),
    source: "TWSE MIS",
  });
}
