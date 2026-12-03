"use client";

import { useState } from "react";
import Link from "next/link";
import { callApi } from "./api";
import { fmtNum } from "./charts/shared";
import { ErrorNotice, SectionHeader } from "./ui";
import { useAiSettings } from "./useAiSettings";
import { OPENAI_KEY_HEADER, SENTIMENT_LABEL, type IAiAnalysis, type IStockContext, type Sentiment } from "@/lib/ai/types";

export type AiState = { status: "idle" } | { status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: IAiAnalysis };

/** 台股慣例：利多紅、利空綠；另以文字與箭頭標示，不只靠顏色 */
const TONE: Record<Sentiment, { badge: string; bar: string; icon: string }> = {
  bullish: { badge: "bg-[var(--up-soft)] text-[var(--up)]", bar: "bg-[var(--up)]", icon: "▲" },
  bearish: { badge: "bg-[var(--down-soft)] text-[var(--down)]", bar: "bg-[var(--down)]", icon: "▼" },
  neutral: { badge: "bg-[var(--surface-2)] text-[var(--text-secondary)]", bar: "bg-[var(--text-tertiary)]", icon: "－" },
};

/**
 * 呼叫本站 POST /api/ai/analyze：帶上使用者存在 localStorage 的 OpenAI Key（header）與模型，
 * 由後端蒐集股票資料後真實呼叫 OpenAI。
 */
export function useAiAnalysis(code: string) {
  const { settings, hydrated, ready } = useAiSettings();
  const [state, setState] = useState<AiState>({ status: "idle" });

  const run = async () => {
    setState({ status: "loading" });
    const r = await callApi<IAiAnalysis>("/api/ai/analyze", {
      method: "POST",
      body: { code, model: settings.model },
      headers: { [OPENAI_KEY_HEADER]: settings.apiKey },
    });
    setState(r.status === "ok" ? { status: "ok", data: r.data } : { status: "error", error: r.status === "error" ? r.error : "分析失敗" });
  };

  return { state, run, settings, hydrated, ready };
}

/** AI 利多／利空分析：使用者自備 OpenAI Key（存在 localStorage），按下按鈕才呼叫（避免無謂花費） */
export default function AiAnalysisPanel({ code, name }: { code: string; name: string }) {
  const { state, run, settings, hydrated, ready } = useAiAnalysis(code);

  return (
    <section className="card card-pad mt-6">
      <SectionHeader
        eyebrow="AI Insight"
        title="AI 利多／利空分析"
        right={
          hydrated &&
          ready && (
            <div className="flex items-center gap-2">
              <span className="meta num hidden sm:inline">{settings.model}</span>
              <button type="button" className="btn btn-primary" onClick={() => void run()} disabled={state.status === "loading"}>
                {state.status === "loading" ? "分析中…" : state.status === "ok" ? "重新分析" : "AI 分析"}
              </button>
            </div>
          )
        }
      />

      {!hydrated && <div className="skeleton h-16 w-full" />}

      {hydrated && !ready && (
        <div className="tile flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--text-secondary)]">
            用你自己的 OpenAI API Key，讓 AI 根據這檔股票目前的報價、法人、本益比、籌碼與新聞，判斷偏利多或利空並說明原因。
          </p>
          <Link href="/settings" className="btn btn-primary">
            前往設定 API Key
          </Link>
        </div>
      )}

      {hydrated && ready && state.status === "idle" && (
        <p className="text-sm text-[var(--text-secondary)]">
          按下「AI 分析」，AI 會根據{name}目前的資料判斷偏利多或利空並說明原因。每次分析會使用你的 OpenAI 額度。
        </p>
      )}

      <AiStateView state={state} />
    </section>
  );
}

/** 分析中／失敗／結果三種狀態的顯示（個股頁區塊與儀表板彈窗共用） */
export function AiStateView({ state }: { state: AiState }) {
  if (state.status === "loading") {
    return (
      <div className="space-y-3" aria-label="AI 分析中">
        <div className="skeleton h-9 w-40" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-5/6" />
        <p className="meta">正在蒐集資料並等待 AI 回覆，通常需要 5～30 秒…</p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="space-y-3">
        <ErrorNotice>AI 分析失敗：{state.error}</ErrorNotice>
        {/Key|模型|設定/.test(state.error) && (
          <Link href="/settings" className="btn btn-secondary">
            前往設定
          </Link>
        )}
      </div>
    );
  }
  if (state.status === "ok") return <AnalysisResult a={state.data} />;
  return null;
}

function AnalysisResult({ a }: { a: IAiAnalysis }) {
  const tone = TONE[a.sentiment];
  const time = new Date(a.generatedAt).toLocaleTimeString("zh-TW", { hour12: false, timeZone: "Asia/Taipei" });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xl font-bold ${tone.badge}`}>
          <span aria-hidden="true" className="text-sm">
            {tone.icon}
          </span>
          {SENTIMENT_LABEL[a.sentiment]}
        </span>
        <div className="min-w-[180px]">
          <div className="flex items-baseline justify-between text-xs text-[var(--text-secondary)]">
            <span>信心程度</span>
            <span className="num font-semibold text-[var(--text-primary)]">{a.confidence}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]" role="meter" aria-valuenow={a.confidence} aria-valuemin={0} aria-valuemax={100} aria-label="信心程度">
            <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${a.confidence}%` }} />
          </div>
        </div>
      </div>

      <p className="mt-4 text-[0.95rem] leading-relaxed text-[var(--text-primary)]">{a.summary}</p>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <FactorList title="利多因素" icon="▲" color="text-[var(--up)]" items={a.bullishFactors} />
        <FactorList title="利空因素" icon="▼" color="text-[var(--down)]" items={a.bearishFactors} />
      </div>

      {a.risks.length > 0 && (
        <div className="tile mt-3">
          <p className="text-xs font-semibold text-[var(--text-primary)]">需要留意</p>
          <ul className="mt-1.5 space-y-1 text-sm text-[var(--text-secondary)]">
            {a.risks.map((r) => (
              <li key={r}>・{r}</li>
            ))}
          </ul>
        </div>
      )}

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]">
          AI 依據的資料
        </summary>
        <BasisTable b={a.basis} />
      </details>

      <p className="meta mt-4">
        模型 <span className="num">{a.model}</span>・本機 {time} 產生・AI 可能出錯，內容僅供參考，不構成投資建議
      </p>
    </div>
  );
}

function FactorList({ title, icon, color, items }: { title: string; icon: string; color: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-[var(--border)] p-4">
      <p className={`text-sm font-semibold ${color}`}>
        <span aria-hidden="true" className="mr-1 text-xs">
          {icon}
        </span>
        {title}
      </p>
      {items.length === 0 ? (
        <p className="meta mt-2">無</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm leading-relaxed text-[var(--text-primary)]">
          {items.map((t) => (
            <li key={t} className="flex gap-2">
              <span aria-hidden="true" className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-[var(--text-tertiary)]" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const n = (v: number | null, digits = 2, suffix = "") => (v === null ? "—" : `${fmtNum(v, digits)}${suffix}`);
const signed = (v: number | null, digits = 0, suffix = "") =>
  v === null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtNum(Math.abs(v), digits)}${suffix}`;

function BasisTable({ b }: { b: IStockContext }) {
  const rows: [string, string][] = [
    ["資料時間", b.asOf || "—"],
    ["成交價", n(b.price.last)],
    ["漲跌幅", signed(b.price.changePercent, 2, "%")],
    ["近 5／20／60 日報酬", `${signed(b.returns.d5, 2, "%")}／${signed(b.returns.d20, 2, "%")}／${signed(b.returns.d60, 2, "%")}`],
    ["近一年報酬", signed(b.returns.d250, 2, "%")],
    ["52 週高／低", `${n(b.returns.high52w)}／${n(b.returns.low52w)}`],
    ["即時本益比／官方本益比", `${n(b.valuation.livePe)}／${n(b.valuation.pe)}`],
    ["股價淨值比／殖利率", `${n(b.valuation.pb)}／${n(b.valuation.dividendYield, 2, "%")}`],
    ["法人合計（最新一日）", `${signed(b.institutional.latestTotalLots, 0, " 張")}${b.institutional.latestDate ? `（${b.institutional.latestDate}）` : ""}`],
    ["近 5 日 外資／投信／自營", `${signed(b.institutional.foreign5dLots)}／${signed(b.institutional.trust5dLots)}／${signed(b.institutional.dealer5dLots)} 張`],
    ["近 20 日法人合計", signed(b.institutional.total20dLots, 0, " 張")],
    ["融資餘額（5 日變化）", `${n(b.margin.marginBalanceLots, 0, " 張")}（${signed(b.margin.marginChange5dLots, 0, " 張")}）`],
    ["融券餘額", n(b.margin.shortBalanceLots, 0, " 張")],
    ["外資持股（20 日變化）", `${n(b.margin.foreignHoldingPct, 2, "%")}（${signed(b.margin.foreignHoldingChange20dPct, 2, " 個百分點")}）`],
    ["新聞標題", `${b.news.length} 則`],
  ];
  return (
    <div className="mt-3">
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-t border-[var(--border)]">
              <th scope="row" className="py-1.5 pr-4 text-left font-normal text-[var(--text-secondary)]">
                {k}
              </th>
              <td className="num py-1.5 text-right text-[var(--text-primary)]">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {b.missing.length > 0 && <p className="meta mt-2">⚠ 未取得：{b.missing.join("、")}</p>}
    </div>
  );
}
