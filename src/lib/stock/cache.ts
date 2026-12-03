/** 失敗結果只快取幾秒：避免一次暫時性連線失敗被快取好幾分鐘，又不會在故障時狂打外部 API */
export const FAILURE_CACHE_LIFE = { stale: 0, revalidate: 1, expire: 5 } as const;

/** 取出 fetch 失敗的底層原因（例：ECONNRESET、UND_ERR_CONNECT_TIMEOUT），方便排查 */
export const fetchErrorDetail = (e: unknown): string => {
  if (e instanceof Error) {
    const cause: unknown = e.cause;
    if (typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string") return cause.code;
    return e.message;
  }
  return String(e);
};
