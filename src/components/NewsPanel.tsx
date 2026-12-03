"use client";

import { useEffect, useState } from "react";
import { callApi, type LoadState } from "./api";
import { ErrorNotice, SectionHeader } from "./ui";
import type { INewsItem } from "@/lib/stock/types";

const INITIAL_COUNT = 8;

/** 「3 小時前」這類相對時間；超過 7 天顯示日期 */
const relativeTime = (iso: string, now: number): string => {
  const t = new Date(iso).getTime();
  if (!iso || Number.isNaN(t)) return "";
  const min = Math.round((now - t) / 60_000);
  if (min < 1) return "剛剛";
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} 小時前`;
  const day = Math.round(hr / 24);
  if (day <= 7) return `${day} 天前`;
  return new Date(iso).toLocaleDateString("zh-TW");
};

/** 個股相關新聞（Yahoo 股市 RSS，經本站 /api/news） */
export default function NewsPanel({ code, name }: { code: string; name: string }) {
  const [state, setState] = useState<LoadState<INewsItem[]>>({ status: "loading" });
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const load = async () => {
      const res = await callApi<INewsItem[]>(`/api/news?code=${code}`);
      setNow(Date.now());
      setState(res);
    };
    void load();
  }, [code]);

  const items = state.status === "ok" ? (expanded ? state.data : state.data.slice(0, INITIAL_COUNT)) : [];

  return (
    <section className="card card-pad mt-6">
      <SectionHeader eyebrow="Latest News" title={`${name} 相關新聞`} right={<span className="meta">資料來源：Yahoo 股市</span>} />

      {state.status === "loading" && (
        <div className="space-y-4" aria-label="載入新聞中">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-3 w-full" />
            </div>
          ))}
        </div>
      )}
      {state.status === "error" && <ErrorNotice>新聞載入失敗：{state.error}</ErrorNotice>}
      {state.status === "ok" && state.data.length === 0 && <p className="text-[var(--text-secondary)]">目前沒有相關新聞</p>}

      {items.length > 0 && (
        <ul className="-mx-3 divide-y divide-[var(--border)]">
          {items.map((n) => (
            <li key={n.link}>
              <a
                href={n.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group block rounded-xl px-3 py-3.5 transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--accent-ring)]"
              >
                <div className="font-semibold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                  {n.title}
                </div>
                {n.summary && <p className="mt-1 line-clamp-2 text-sm text-[var(--text-secondary)]">{n.summary}</p>}
                <div className="meta mt-1.5">
                  {relativeTime(n.publishedAt, now)}
                  <span className="sr-only">（另開新視窗）</span>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}

      {state.status === "ok" && state.data.length > INITIAL_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="btn btn-secondary mt-4"
        >
          {expanded ? "收合" : `顯示全部 ${state.data.length} 則`}
        </button>
      )}
    </section>
  );
}
