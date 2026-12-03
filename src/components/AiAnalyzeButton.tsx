"use client";

import { useRef } from "react";
import Link from "next/link";
import { AiStateView, useAiAnalysis } from "./AiAnalysisPanel";

/**
 * 儀表板卡片上的「AI 分析」按鈕：按下後開啟對話框並呼叫本站 POST /api/ai/analyze
 * （帶使用者自己的 OpenAI Key，真實呼叫 OpenAI）。分析完再次打開會先顯示上次結果，不重複扣額度。
 */
export default function AiAnalyzeButton({ code, name }: { code: string; name: string }) {
  const { state, run, settings, hydrated, ready } = useAiAnalysis(code);
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (hydrated && !ready) {
    return (
      <Link href="/settings" className="btn btn-secondary w-full" title="先設定 OpenAI API Key 才能使用 AI 分析">
        <SparkIcon />
        設定 Key 後可 AI 分析
      </Link>
    );
  }

  const open = () => {
    dialogRef.current?.showModal();
    if (state.status === "idle" || state.status === "error") void run();
  };

  return (
    <>
      <button type="button" className="btn btn-secondary w-full" onClick={open} disabled={!hydrated}>
        <SparkIcon />
        {state.status === "loading" ? "AI 分析中…" : state.status === "ok" ? "查看 AI 分析" : "AI 分析"}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`ai-dialog-title-${code}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto w-[min(720px,calc(100vw-2rem))] max-h-[calc(100vh-4rem)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <div className="card-pad">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">AI Insight</p>
              <h2 id={`ai-dialog-title-${code}`} className="section-title mt-1">
                {name} <span className="num text-[var(--text-secondary)]">{code}</span>・AI 利多／利空分析
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {(state.status === "ok" || state.status === "error") && (
                <button type="button" className="btn btn-secondary" onClick={() => void run()}>
                  重新分析
                </button>
              )}
              <button
                type="button"
                aria-label="關閉"
                onClick={() => dialogRef.current?.close()}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>
          <AiStateView state={state} />
          {state.status !== "ok" && <p className="meta num mt-4">模型 {settings.model}</p>}
        </div>
      </dialog>
    </>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-[var(--accent)]" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5 9.4 5.6 13.5 7 9.4 8.4 8 12.5 6.6 8.4 2.5 7l4.1-1.4L8 1.5Zm4.5 8.5.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" />
    </svg>
  );
}
