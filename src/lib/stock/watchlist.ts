import { connectDb } from "@/lib/db/mongoose";
import { AppMeta, WatchlistItem } from "@/lib/db/models";
import { DEFAULT_WATCHLIST, MAX_WATCHLIST } from "./constants";
import { findStock } from "./stockList";
import { fail, isValidStockCode, ok, type IWatchlistEntry, type Result } from "./types";


const SEEDED_KEY = "watchlistSeeded";

type LeanItem = { code: string; name: string; market: "twse" | "tpex"; addedAt: Date };
const toEntry = (d: LeanItem): IWatchlistEntry => ({
  code: d.code,
  name: d.name,
  market: d.market,
  addedAt: d.addedAt.toISOString(),
});

/** 只在資料庫第一次使用時放入預設 5 檔；之後即使使用者清空也不會再放回去 */
async function seedOnce(): Promise<void> {
  const seeded = await AppMeta.exists({ key: SEEDED_KEY });
  if (seeded) return;

  const infos = await Promise.all(DEFAULT_WATCHLIST.map((c) => findStock(c)));
  const now = Date.now();
  const ops = infos
    .filter((i) => i !== null)
    .map((info, idx) => ({
      updateOne: {
        filter: { code: info.code },
        // addedAt 依序遞增，維持預設順序
        update: { $setOnInsert: { code: info.code, name: info.name, market: info.market, addedAt: new Date(now + idx) } },
        upsert: true,
      },
    }));
  if (ops.length > 0) await WatchlistItem.bulkWrite(ops);
  await AppMeta.updateOne({ key: SEEDED_KEY }, { $set: { value: "true" } }, { upsert: true });
}

/** 取得追蹤清單（依加入時間排序） */
export async function listWatchlist(): Promise<Result<IWatchlistEntry[]>> {
  const db = await connectDb();
  if (!db.ok) return db;
  try {
    await seedOnce();
    const docs = await WatchlistItem.find().sort({ addedAt: 1 }).lean<LeanItem[]>();
    return ok(docs.map(toEntry));
  } catch (e: unknown) {
    return fail(`讀取追蹤清單失敗：${e instanceof Error ? e.message : String(e)}`, 500);
  }
}

/** 加入一檔股票：驗證代號存在、不可重複、不可超過上限 */
export async function addToWatchlist(rawCode: string): Promise<Result<IWatchlistEntry>> {
  const code = rawCode.trim().toUpperCase();
  if (!isValidStockCode(code)) return fail("股票代號格式錯誤", 400);

  const info = await findStock(code);
  if (!info) return fail(`找不到股票代號 ${code}（僅支援上市、上櫃）`, 404);

  const db = await connectDb();
  if (!db.ok) return db;
  try {
    await seedOnce();
    if (await WatchlistItem.exists({ code })) return fail(`${info.name}（${code}）已在追蹤清單中`, 409);
    if ((await WatchlistItem.countDocuments()) >= MAX_WATCHLIST) {
      return fail(`追蹤清單最多 ${MAX_WATCHLIST} 檔，請先移除其他股票`, 400);
    }
    const doc = await WatchlistItem.create({ code, name: info.name, market: info.market });
    return ok(toEntry(doc.toObject()));
  } catch (e: unknown) {
    return fail(`加入追蹤清單失敗：${e instanceof Error ? e.message : String(e)}`, 500);
  }
}

/** 移除一檔股票 */
export async function removeFromWatchlist(rawCode: string): Promise<Result<{ code: string }>> {
  const code = rawCode.trim().toUpperCase();
  if (!isValidStockCode(code)) return fail("股票代號格式錯誤", 400);

  const db = await connectDb();
  if (!db.ok) return db;
  try {
    const res = await WatchlistItem.deleteOne({ code });
    if (res.deletedCount === 0) return fail(`${code} 不在追蹤清單中`, 404);
    return ok({ code });
  } catch (e: unknown) {
    return fail(`移除失敗：${e instanceof Error ? e.message : String(e)}`, 500);
  }
}
