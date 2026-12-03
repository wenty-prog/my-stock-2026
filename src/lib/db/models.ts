import { model, models, Schema, type Model } from "mongoose";
import type { Market } from "@/lib/stock/types";

/** 追蹤清單中的一檔股票 */
export interface IWatchlistItemDoc {
  code: string;
  name: string;
  market: Market;
  addedAt: Date;
}

const watchlistItemSchema = new Schema<IWatchlistItemDoc>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true },
    market: { type: String, required: true, enum: ["twse", "tpex"] },
    addedAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

/** 熱更新時模型已註冊過就直接沿用 */
export const WatchlistItem: Model<IWatchlistItemDoc> =
  (models.WatchlistItem as Model<IWatchlistItemDoc> | undefined) ??
  model<IWatchlistItemDoc>("WatchlistItem", watchlistItemSchema);

/** 應用程式設定（目前只用來記錄「預設清單是否已初始化」） */
export interface IAppMetaDoc {
  key: string;
  value: string;
}

const appMetaSchema = new Schema<IAppMetaDoc>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true },
  },
  { versionKey: false },
);

export const AppMeta: Model<IAppMetaDoc> =
  (models.AppMeta as Model<IAppMetaDoc> | undefined) ?? model<IAppMetaDoc>("AppMeta", appMetaSchema);
