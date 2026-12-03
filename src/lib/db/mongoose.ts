import mongoose from "mongoose";
import { fail, ok, type Result } from "@/lib/stock/types";

/**
 * 共用 MongoDB 連線。
 * 開發模式熱更新會重新載入模組，所以把連線 Promise 掛在 globalThis，避免重複建立連線。
 */
const globalForMongoose = globalThis as typeof globalThis & {
  mongooseConn?: Promise<typeof mongoose> | null;
};

export async function connectDb(): Promise<Result<typeof mongoose>> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return fail("伺服器未設定 MONGODB_URI 環境變數", 500);

  if (!globalForMongoose.mongooseConn) {
    globalForMongoose.mongooseConn = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      dbName: process.env.MONGODB_DB || undefined,
    });
  }
  try {
    return ok(await globalForMongoose.mongooseConn);
  } catch (e: unknown) {
    // 連線失敗時清掉快取，下次請求可重試
    globalForMongoose.mongooseConn = null;
    const msg = e instanceof Error ? e.message : String(e);
    return fail(`無法連線到 MongoDB：${msg}`, 503);
  }
}
