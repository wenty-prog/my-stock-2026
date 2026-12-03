import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE, fetchErrorDetail } from "./cache";
import { getRealtimeQuote, getTaipeiSession, taipeiToday } from "./mis";
import {
  fail,
  isRecord,
  ok,
  type IAfterHoursData,
  type IInstitutionalDay,
  type Market,
  type Result,
} from "./types";

/*
 * 盤後資料（皆為公開資料、免 token）：
 * - 三大法人買賣超：上市＝證交所 T86；上櫃＝櫃買 dailyTrade。不帶日期時回傳「最新已公布」的交易日。
 * - 本益比／殖利率／股價淨值比：上市＝TWSE OpenAPI BWIBBU_ALL；上櫃＝TPEx OpenAPI peratio_analysis。
 */
const TWSE_T86 = "https://www.twse.com.tw/rwd/zh/fund/T86?selectType=ALLBUT0999&response=json";
const TPEX_INSTI = "https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=EW&response=json";
const TWSE_PER = "https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL";
const TPEX_PER = "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis";

/** "20,464,759" → 20464759；"-"、空字串 → null */
const parseNum = (s: unknown): number | null => {
  if (typeof s !== "string") return null;
  const t = s.replace(/,/g, "").trim();
  if (t === "" || t === "-" || t === "--") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const lots = (shares: unknown): number => Math.round((parseNum(shares) ?? 0) / 1000);

/** "20261202" / "115/12/02" / "1151202" → "2026-12-02" */
const toIsoDate = (s: string): string => {
  const t = s.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{2,3})\/?(\d{2})\/?(\d{2})$/.exec(t);
  if (m) return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
  return t;
};

async function getJson(url: string, label: string): Promise<Result<unknown>> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return fail(`${label} 回應 HTTP ${res.status}`);
    return ok(await res.json());
  } catch (e: unknown) {
    return fail(`無法連線到 ${label}（${fetchErrorDetail(e)}）`);
  }
}

interface IInstitutionalTable {
  date: string;
  rows: Record<string, IInstitutionalDay>;
}

/** 輪詢期間每分鐘最多實際抓一次 */
const POLL_CACHE = { stale: 30, revalidate: 60, expire: 600 } as const;

/** 證交所 T86：欄位 4 外資(不含自營)、7 外資自營、10 投信、11 自營商合計、18 三大法人合計（單位：股） */
async function getTwseInstitutionalTable(): Promise<Result<IInstitutionalTable>> {
  "use cache";
  const load = async (): Promise<Result<IInstitutionalTable>> => {
    const raw = await getJson(TWSE_T86, "證交所 T86");
    if (!raw.ok) return raw;
    const j = raw.value;
    if (!isRecord(j) || j.stat !== "OK" || typeof j.date !== "string" || !Array.isArray(j.data)) {
      return fail("證交所 T86 尚無資料");
    }
    const date = toIsoDate(j.date);
    const rows: Record<string, IInstitutionalDay> = {};
    for (const r of j.data) {
      if (!Array.isArray(r) || r.length < 19 || typeof r[0] !== "string") continue;
      const foreign = lots(r[4]) + lots(r[7]);
      rows[r[0].trim()] = { date, foreign, trust: lots(r[10]), dealer: lots(r[11]), total: lots(r[18]) };
    }
    return ok({ date, rows });
  };
  const result = await load();
  if (result.ok) cacheLife(POLL_CACHE);
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

/** 櫃買 dailyTrade：欄位 10 外資合計、13 投信、22 自營商合計、23 三大法人合計（單位：股） */
async function getTpexInstitutionalTable(): Promise<Result<IInstitutionalTable>> {
  "use cache";
  const load = async (): Promise<Result<IInstitutionalTable>> => {
    const raw = await getJson(TPEX_INSTI, "櫃買中心三大法人");
    if (!raw.ok) return raw;
    const j = raw.value;
    const table: unknown = isRecord(j) && Array.isArray(j.tables) ? j.tables[0] : null;
    if (!isRecord(table) || typeof table.date !== "string" || !Array.isArray(table.data)) {
      return fail("櫃買中心三大法人尚無資料");
    }
    const date = toIsoDate(table.date);
    const rows: Record<string, IInstitutionalDay> = {};
    for (const r of table.data) {
      if (!Array.isArray(r) || r.length < 24 || typeof r[0] !== "string") continue;
      rows[r[0].trim()] = { date, foreign: lots(r[10]), trust: lots(r[13]), dealer: lots(r[22]), total: lots(r[23]) };
    }
    return ok({ date, rows });
  };
  const result = await load();
  if (result.ok) cacheLife(POLL_CACHE);
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

interface IValuationRow {
  date: string;
  pe: number | null;
  pb: number | null;
  dividendYield: number | null;
}

/** 本益比等資料一天只更新一次，10 分鐘重抓即可 */
const DAILY_CACHE = { stale: 300, revalidate: 600, expire: 3600 } as const;

async function getValuationTable(market: Market): Promise<Result<Record<string, IValuationRow>>> {
  "use cache";
  const load = async (): Promise<Result<Record<string, IValuationRow>>> => {
    const raw = await getJson(market === "twse" ? TWSE_PER : TPEX_PER, market === "twse" ? "TWSE 本益比" : "櫃買本益比");
    if (!raw.ok) return raw;
    if (!Array.isArray(raw.value)) return fail("本益比資料格式不符");

    const rows: Record<string, IValuationRow> = {};
    for (const r of raw.value) {
      if (!isRecord(r)) continue;
      const code = market === "twse" ? r.Code : r.SecuritiesCompanyCode;
      if (typeof code !== "string" || typeof r.Date !== "string") continue;
      rows[code.trim()] = {
        date: toIsoDate(r.Date),
        pe: parseNum(market === "twse" ? r.PEratio : r.PriceEarningRatio),
        pb: parseNum(market === "twse" ? r.PBratio : r.PriceBookRatio),
        dividendYield: parseNum(market === "twse" ? r.DividendYield : r.YieldRatio),
      };
    }
    return ok(rows);
  };
  const result = await load();
  if (result.ok) cacheLife(DAILY_CACHE);
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

/**
 * 組合三大法人＋本益比＋即時本益比。
 * 即時本益比 = 即時價 ÷ 近四季 EPS；EPS 由官方本益比反推（官方本益比當日收盤 ÷ 本益比）。
 */
export async function getAfterHoursData(code: string, market: Market, now: Date): Promise<Result<IAfterHoursData>> {
  const today = taipeiToday(now);
  const session = getTaipeiSession(now);

  const [inst, val, rt] = await Promise.all([
    market === "twse" ? getTwseInstitutionalTable() : getTpexInstitutionalTable(),
    getValuationTable(market),
    getRealtimeQuote(code, market, now),
  ]);

  const warnings: string[] = [];
  if (!inst.ok) warnings.push(inst.error);
  if (!val.ok) warnings.push(val.error);
  if (!rt.ok) warnings.push(rt.error);

  const instRow = inst.ok ? (inst.value.rows[code] ?? null) : null;
  const valRow = val.ok ? (val.value[code] ?? null) : null;
  if (!instRow && !valRow) return fail(warnings.join("；") || `查無 ${code} 的三大法人與本益比資料`, 404);

  let valuation: IAfterHoursData["valuation"] = null;
  if (valRow) {
    const livePrice = rt.ok ? rt.value.price : null;
    // 官方本益比日期＝即時資料日期 → 用當日收盤（即時價）；否則用昨收
    const base = rt.ok ? (valRow.date === rt.value.date ? rt.value.price : rt.value.prevClose) : null;
    const eps = valRow.pe && valRow.pe > 0 && base ? base / valRow.pe : null;
    const livePe = eps && livePrice ? Math.round((livePrice / eps) * 100) / 100 : null;
    valuation = { ...valRow, eps: eps ? Math.round(eps * 100) / 100 : null, livePe, livePrice };
  }

  const isToday = instRow?.date === today;
  return ok({
    code,
    market,
    today,
    session,
    institutional: instRow ? { ...instRow, isToday } : null,
    valuation,
    finalForToday: isToday && session !== "open",
    warnings,
    source: "TWSE/TPEx",
  });
}
