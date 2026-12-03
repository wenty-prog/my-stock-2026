/** 前後端共用常數（此檔不可引用伺服器端套件，前端也會載入） */

/** 第一次使用時自動放入的預設追蹤清單 */
export const DEFAULT_WATCHLIST = ["2330", "2317", "2454", "2308", "2881"] as const;

/** 追蹤清單上限（也是儀表板一次查詢的上限） */
export const MAX_WATCHLIST = 20;
