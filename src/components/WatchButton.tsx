"use client";

import { useState } from "react";
import { useWatchlist } from "./useWatchlist";

/** 個股頁的「加入追蹤／已追蹤」切換按鈕 */
export default function WatchButton({ code }: { code: string }) {
  const watchlist = useWatchlist();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (watchlist.state.status === "loading") return null;
  if (watchlist.state.status === "error") {
    return <span className="text-xs text-[var(--text-secondary)]" title={watchlist.state.error}>追蹤清單無法使用</span>;
  }

  const watching = watchlist.has(code);
  const toggle = async () => {
    setBusy(true);
    const err = watching ? await watchlist.remove(code) : await watchlist.add(code);
    setError(err ?? "");
    setBusy(false);
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={watching}
        className={`btn ${watching ? "btn-secondary" : "btn-primary"}`}
        title={watching ? "點擊移除追蹤" : undefined}
      >
        <span aria-hidden="true" className={watching ? "text-[#f5a524]" : ""}>
          {watching ? "★" : "☆"}
        </span>
        {watching ? "已追蹤" : "加入追蹤"}
      </button>
      {error && <span className="text-xs text-[var(--error)]">{error}</span>}
    </span>
  );
}
