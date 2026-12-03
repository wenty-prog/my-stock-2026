"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { callApi } from "./api";
import { isValidStockCode, type IStockInfo } from "@/lib/stock/types";

const DEBOUNCE_MS = 200;
const MARKET_LABEL = { twse: "上市", tpex: "上櫃" } as const;

interface IStockSearchProps {
  /** 有給就改為「選取後呼叫 onSelect」，否則預設跳到個股頁 */
  onSelect?: (code: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

/** 股票搜尋框：輸入代號或名稱，下拉選單可用滑鼠或 ↑↓ Enter 選擇 */
export default function StockSearch({
  onSelect,
  placeholder = "搜尋股票代號或名稱，例：2330、台積電",
  ariaLabel = "搜尋股票代號或名稱",
}: IStockSearchProps) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IStockInfo[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 輸入停頓 200ms 才查詢，避免每打一個字就打一次 API
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await callApi<IStockInfo[]>(`/api/stocks/search?q=${encodeURIComponent(q)}`);
      if (cancelled) return;
      setLoading(false);
      if (res.status === "ok") {
        setResults(res.data);
        setError("");
      } else {
        setResults([]);
        setError(res.status === "error" ? res.error : "");
      }
      setActive(-1);
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const go = (code: string) => {
    setOpen(false);
    setQuery("");
    setResults([]);
    if (onSelect) {
      onSelect(code);
      return;
    }
    inputRef.current?.blur();
    router.push(`/stock/${code}`);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = results[active] ?? results[0];
      if (picked) go(picked.code);
      else if (isValidStockCode(query.trim().toUpperCase())) go(query.trim().toUpperCase());
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const hasQuery = query.trim().length > 0;
  const showList = open && hasQuery;

  return (
    <div className="relative w-full">
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]"
      >
        <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (!e.target.value.trim()) setResults([]);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="input"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 shadow-[var(--shadow-lg)]"
        >
          {results.map((s, i) => (
            <li
              key={s.code}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown 先於 input 的 blur，避免選單先關掉點不到
              onMouseDown={(e) => {
                e.preventDefault();
                go(s.code);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                i === active ? "bg-[var(--accent-soft)]" : ""
              }`}
            >
              <span className="num w-14 shrink-0 font-semibold text-[var(--text-primary)]">{s.code}</span>
              <span className="flex-1 truncate text-[var(--text-primary)]">{s.name}</span>
              <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 text-[0.6875rem] text-[var(--text-secondary)]">
                {MARKET_LABEL[s.market]}・{s.industry.split("、")[0]}
              </span>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-[var(--text-secondary)]">
              {loading ? "搜尋中…" : error ? `搜尋失敗：${error}` : "找不到符合的股票"}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
