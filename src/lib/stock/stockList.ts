import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE } from "./cache";
import { fetchDataset } from "./finmind";
import { fail, isRecord, isValidStockCode, ok, type IStockInfo, type Result } from "./types";

interface IStockInfoRow {
  stock_id: string;
  stock_name: string;
  type: string;
  industry_category: string;
  date: string;
}
const isInfoRow = (v: unknown): v is IStockInfoRow =>
  isRecord(v) &&
  typeof v.stock_id === "string" &&
  typeof v.stock_name === "string" &&
  typeof v.type === "string" &&
  typeof v.industry_category === "string" &&
  typeof v.date === "string";

/**
 * 上市＋上櫃股票清單（FinMind TaiwanStockInfo），每天更新一次即可。
 * - 排除興櫃（MIS 不支援）與指數
 * - 排除資料日期比最新日期早一年以上的（多半已下市）
 * - 同一檔有多個產業別時合併
 */
export async function getStockList(): Promise<Result<IStockInfo[]>> {
  "use cache";
  const load = async (): Promise<Result<IStockInfo[]>> => {
    const raw = await fetchDataset("TaiwanStockInfo");
    if (!raw.ok) return raw;

    const rows = raw.value
      .filter(isInfoRow)
      .filter((r) => (r.type === "twse" || r.type === "tpex") && r.industry_category !== "Index" && isValidStockCode(r.stock_id));

    const latest = rows.reduce((m, r) => (/^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date > m ? r.date : m), "");
    const cutoff = latest ? `${Number(latest.slice(0, 4)) - 1}${latest.slice(4)}` : "";

    const byCode = new Map<string, IStockInfo>();
    for (const r of rows) {
      if (cutoff && r.date < cutoff) continue;
      const existing = byCode.get(r.stock_id);
      if (existing) {
        if (!existing.industry.split("、").includes(r.industry_category)) existing.industry += `、${r.industry_category}`;
        continue;
      }
      byCode.set(r.stock_id, {
        code: r.stock_id,
        name: r.stock_name.trim(),
        market: r.type === "twse" ? "twse" : "tpex",
        industry: r.industry_category,
      });
    }
    if (byCode.size === 0) return fail("FinMind 股票清單是空的");
    return ok([...byCode.values()].sort((a, b) => a.code.localeCompare(b.code)));
  };
  const result = await load();
  if (result.ok) cacheLife("days");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}

/** 依代號找一檔股票；清單抓不到時回傳 null（呼叫端自行降級處理） */
export async function findStock(code: string): Promise<IStockInfo | null> {
  const list = await getStockList();
  return list.ok ? (list.value.find((s) => s.code === code) ?? null) : null;
}

/**
 * 搜尋：代號完全相符 > 代號開頭相符 > 名稱開頭相符 > 名稱包含。
 * 同一級內，代號越短（一般股優先於權證類）越前面。
 */
export function searchStocks(list: IStockInfo[], query: string, limit = 12): IStockInfo[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const rank = (s: IStockInfo): number => {
    const name = s.name.toUpperCase();
    if (s.code === q) return 0;
    if (s.code.startsWith(q)) return 1;
    if (name.startsWith(q)) return 2;
    if (name.includes(q)) return 3;
    return -1;
  };
  return list
    .map((s) => ({ s, r: rank(s) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.s.code.length - b.s.code.length || a.s.code.localeCompare(b.s.code))
    .slice(0, limit)
    .map((x) => x.s);
}
