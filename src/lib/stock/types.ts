// 共用型別：後端 API 與前端共用的資料結構

/** Result Pattern：成功或失敗，不用 throw 傳遞商業邏輯錯誤 */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string; status: number };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T>(error: string, status = 502): Result<T> => ({ ok: false, error, status });

/** 單一股票的最新報價（來源：TWSE OpenAPI，最近交易日收盤） */
export interface IStockQuote {
  code: string;
  name: string;
  /** 交易日期 YYYY-MM-DD（已由民國年轉為西元） */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** 漲跌價差 */
  change: number;
  /** 漲跌幅（%） */
  changePercent: number;
  /** 成交股數 */
  volume: number;
  source: "TWSE OpenAPI";
}

/** 一根日 K（來源：FinMind） */
export interface IDailyBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IStockHistory {
  code: string;
  startDate: string;
  bars: IDailyBar[];
  source: "FinMind";
}

/** 上市（twse）或上櫃（tpex） */
export type Market = "twse" | "tpex";

/** 股票清單中的一檔（來源：FinMind TaiwanStockInfo） */
export interface IStockInfo {
  code: string;
  name: string;
  market: Market;
  /** 產業別，多個以「、」分隔 */
  industry: string;
}

/** 五檔報價的一檔 */
export interface IOrderLevel {
  price: number;
  /** 張數 */
  volume: number;
}

/** 盤中即時報價（來源：證交所 MIS） */
export interface IRealtimeQuote {
  code: string;
  name: string;
  market: Market;
  /** 資料日期 YYYY-MM-DD */
  date: string;
  /** 最後成交時間 HH:mm:ss */
  time: string;
  /** 最新成交價；若此刻尚無成交則為 null */
  price: number | null;
  prevClose: number;
  open: number | null;
  high: number | null;
  low: number | null;
  change: number | null;
  changePercent: number | null;
  /** 累積成交量（張） */
  volume: number;
  limitUp: number;
  limitDown: number;
  bids: IOrderLevel[];
  asks: IOrderLevel[];
  /** 伺服器判斷目前是否在交易時段（台北時間週一至週五 09:00–13:35） */
  marketOpen: boolean;
  source: "TWSE MIS";
}

/** 單日三大法人買賣超（張） */
export interface IInstitutionalDay {
  date: string;
  foreign: number;
  trust: number;
  dealer: number;
  total: number;
}

/** 單日融資融券餘額（張） */
export interface IMarginDay {
  date: string;
  marginBalance: number;
  shortBalance: number;
}

/** 單日外資持股比例（%） */
export interface IForeignHoldingDay {
  date: string;
  ratio: number;
}

/** 籌碼面資料（來源：FinMind） */
export interface IStockChips {
  code: string;
  startDate: string;
  institutional: IInstitutionalDay[];
  margin: IMarginDay[];
  foreignHolding: IForeignHoldingDay[];
  /** 個別資料集失敗時的訊息（其他資料集仍會回傳） */
  warnings: string[];
  source: "FinMind";
}

/**
 * 台北時間的交易時段（週一～五，未含國定假日）：
 * pre 09:00 前｜open 09:00–13:35｜post 13:35–18:00（等盤後資料公布）｜closed 18:00 後與週末
 */
export type MarketSession = "pre" | "open" | "post" | "closed";

/** 盤後籌碼＋估值（三大法人買賣超、本益比），供自動輪詢區塊使用 */
export interface IAfterHoursData {
  code: string;
  market: Market;
  /** 今天（台北）YYYY-MM-DD */
  today: string;
  session: MarketSession;
  /** 最新一個已公布交易日的三大法人買賣超（張）；查無則為 null */
  institutional: (IInstitutionalDay & { isToday: boolean }) | null;
  valuation: {
    /** 官方本益比等資料的日期 */
    date: string;
    /** 官方本益比（虧損公司為 null） */
    pe: number | null;
    pb: number | null;
    dividendYield: number | null;
    /** 以官方本益比反推的近四季 EPS */
    eps: number | null;
    /** 即時價／EPS 算出的即時本益比 */
    livePe: number | null;
    livePrice: number | null;
  } | null;
  /** 今日盤後三大法人已公布 → 前端可停止輪詢 */
  finalForToday: boolean;
  warnings: string[];
  source: "TWSE/TPEx";
}

/** 追蹤清單中的一檔股票（存在 MongoDB） */
export interface IWatchlistEntry {
  code: string;
  name: string;
  market: Market;
  /** ISO 時間字串 */
  addedAt: string;
}

/** 一則新聞（來源：Yahoo 股市 RSS） */
export interface INewsItem {
  title: string;
  link: string;
  /** ISO 時間字串 */
  publishedAt: string;
  summary: string;
}

/** 儀表板中的一檔股票 */
export interface IDashboardItem {
  info: IStockInfo;
  realtime: IRealtimeQuote | null;
  afterHours: IAfterHoursData | null;
  errors: string[];
}

/** 儀表板批次資料 */
export interface IDashboardData {
  today: string;
  session: MarketSession;
  items: IDashboardItem[];
  /** 所有股票今日盤後三大法人皆已公布 → 前端停止輪詢 */
  allFinal: boolean;
}

/** 我們自己 API 的統一回應格式 */
export type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: string };

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** 驗證股票代號（4~6 碼英數，例：2330、0050、00878） */
export const isValidStockCode = (code: string): boolean => /^[0-9A-Z]{4,6}$/.test(code);
