import { cacheLife } from "next/cache";
import { FAILURE_CACHE_LIFE, fetchErrorDetail } from "./cache";
import { fail, ok, type INewsItem, type Result } from "./types";

/** Yahoo 股市個股新聞 RSS（公開、免 token），s=股票代號 */
const YAHOO_RSS = "https://tw.stock.yahoo.com/rss";

/** 取出 <tag>…</tag> 的內容，支援 CDATA */
const pick = (xml: string, tag: string): string => {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!m) return "";
  const raw = m[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(raw);
  return cdata ? cdata[1] : raw;
};

/** 解碼常見 HTML entity，並移除殘留標籤（摘要只顯示純文字） */
const toPlainText = (s: string): string =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();

/** 只允許 http(s) 連結，避免 javascript: 之類的網址被渲染成連結 */
const safeLink = (s: string): string | null => {
  try {
    const u = new URL(toPlainText(s));
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};

/** 抓個股相關新聞，快取數分鐘（RSS 的 ttl 為 5 分鐘） */
export async function getYahooNews(code: string, limit = 20): Promise<Result<INewsItem[]>> {
  "use cache";
  const load = async (): Promise<Result<INewsItem[]>> => {
    const url = new URL(YAHOO_RSS);
    url.searchParams.set("s", code);

    let xml: string;
    try {
      const res = await fetch(url, { headers: { Accept: "application/rss+xml, application/xml", "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) return fail(`Yahoo RSS 回應 HTTP ${res.status}`);
      xml = await res.text();
    } catch (e: unknown) {
      return fail(`無法連線到 Yahoo RSS（${fetchErrorDetail(e)}）`);
    }

    const items: INewsItem[] = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const block = m[1];
      const link = safeLink(pick(block, "link"));
      const title = toPlainText(pick(block, "title"));
      if (!link || !title) continue;
      const date = new Date(pick(block, "pubDate"));
      items.push({
        title,
        link,
        publishedAt: Number.isNaN(date.getTime()) ? "" : date.toISOString(),
        summary: toPlainText(pick(block, "description")).slice(0, 160),
      });
      if (items.length >= limit) break;
    }
    if (items.length === 0 && !xml.includes("<rss")) return fail("Yahoo RSS 回傳格式不符");
    return ok(items);
  };
  const result = await load();
  if (result.ok) cacheLife("minutes");
  else cacheLife(FAILURE_CACHE_LIFE);
  return result;
}
