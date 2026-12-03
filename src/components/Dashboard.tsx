"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AiAnalyzeButton from "./AiAnalyzeButton";
import { callApi } from "./api";
import { signColor } from "./AfterHoursPanel";
import Sparkline from "./charts/Sparkline";
import { fmtNum, fmtSignedLots } from "./charts/shared";
import StatusPill from "./StatusPill";
import StockSearch from "./StockSearch";
import { ChangeBadge, ErrorNotice, SectionHeader } from "./ui";
import { nextPollDelay, pollingLabel, usePolling } from "./usePolling";
import { useWatchlist } from "./useWatchlist";
import { MAX_WATCHLIST } from "@/lib/stock/constants";
import type { IDashboardData, IDashboardItem, IStockHistory } from "@/lib/stock/types";

const SPARK_DAYS = 45;

/**
 * 追蹤清單儀表板：清單存在 MongoDB，可加入／移除股票。
 * 每檔顯示即時價、近月走勢、三大法人、本益比；盤中 5 秒輪詢，盤後資料齊全即停止。
 */
export default function Dashboard() {
  const watchlist = useWatchlist();
  const codes = watchlist.state.status === "ok" ? watchlist.state.data.map((x) => x.code) : [];
  const { state, delay, updatedAt } = usePolling<IDashboardData>(
    codes.length > 0 ? `/api/dashboard?codes=${codes.join(",")}` : null,
    (d) => nextPollDelay(d.session, d.allFinal),
  );
  const sparks = useSparklines(codes);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const onAdd = async (code: string) => {
    const err = await watchlist.add(code);
    setMessage(err ? { kind: "error", text: err } : { kind: "ok", text: `已加入 ${code}` });
  };
  const onRemove = async (code: string, name: string) => {
    const err = await watchlist.remove(code);
    setMessage(err ? { kind: "error", text: err } : { kind: "ok", text: `已移除 ${name}（${code}）` });
  };

  // 只顯示仍在清單中的股票（剛移除的不必等下次輪詢才消失）
  const items = state.status === "ok" ? state.data.items.filter((x) => codes.includes(x.info.code)) : [];
  const listError = watchlist.state.status === "error" ? watchlist.state.error : null;
  const loadingCards = watchlist.state.status === "loading" || (codes.length > 0 && state.status === "loading");

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      {/* ===== 頁首 ===== */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Watchlist Overview</p>
          <h1 className="mt-1.5 text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            我的追蹤總覽
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {state.status === "ok" && codes.length > 0
              ? `${state.data.today}・本機 ${updatedAt} 更新`
              : watchlist.state.status === "loading" || codes.length > 0
                ? "載入中…"
                : "追蹤清單上的股票會在這裡即時更新"}
          </p>
        </div>
        {state.status === "ok" && codes.length > 0 && (
          <StatusPill live={delay !== null} text={pollingLabel(state.data.session, delay, state.data.allFinal)} />
        )}
      </div>

      {/* ===== 摘要指標 ===== */}
      {items.length > 0 && <SummaryStrip items={items} />}

      {/* ===== 追蹤清單管理 ===== */}
      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <div className="shrink-0">
          <p className="text-sm font-semibold text-[var(--text-primary)]">管理追蹤清單</p>
          {watchlist.state.status === "ok" && (
            <p className="meta mt-0.5">
              已追蹤 <span className="num">{codes.length}</span>／{MAX_WATCHLIST} 檔
            </p>
          )}
        </div>
        <div className="w-full sm:max-w-md">
          <StockSearch onSelect={onAdd} placeholder="輸入代號或名稱加入追蹤，例：2603、長榮" ariaLabel="加入追蹤的股票" />
        </div>
        {message && (
          <span
            role="status"
            className={`text-sm ${message.kind === "error" ? "text-[var(--error)]" : "text-[var(--text-secondary)]"}`}
          >
            {message.kind === "ok" && <span className="mr-1 text-[var(--accent)]">✓</span>}
            {message.text}
          </span>
        )}
      </div>

      {listError && (
        <div className="mb-6">
          <ErrorNotice>追蹤清單載入失敗：{listError}</ErrorNotice>
        </div>
      )}
      {state.status === "error" && codes.length > 0 && (
        <div className="mb-6">
          <ErrorNotice>儀表板載入失敗：{state.error}</ErrorNotice>
        </div>
      )}
      {watchlist.state.status === "ok" && codes.length === 0 && (
        <div className="card flex flex-col items-center border-dashed px-6 py-14 text-center">
          <p className="text-base font-semibold text-[var(--text-primary)]">追蹤清單是空的</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">用上方的輸入框搜尋股票代號或名稱，加入你想關注的個股。</p>
        </div>
      )}

      {/* ===== 股票卡片 ===== */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {loadingCards && Array.from({ length: codes.length || 5 }, (_, i) => <CardSkeleton key={i} />)}
        {items.map((item) => (
          <StockCard
            key={item.info.code}
            item={item}
            spark={sparks[item.info.code]}
            onRemove={() => void onRemove(item.info.code, item.info.name)}
          />
        ))}
      </div>

      {/* ===== 三大法人與本益比總表 ===== */}
      {items.length > 0 && <ComparisonTable items={items} />}
    </div>
  );
}

/** 近一個多月收盤價（走勢線用）；每檔只抓一次，新加入的股票才補抓 */
function useSparklines(codes: string[]): Record<string, number[]> {
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const key = codes.join(",");
  useEffect(() => {
    const missing = key.split(",").filter((c) => c && !(c in sparks));
    if (missing.length === 0) return;
    const load = async () => {
      const results = await Promise.all(
        missing.map(async (code) => {
          const r = await callApi<IStockHistory>(`/api/finmind/history?code=${code}&days=${SPARK_DAYS}`);
          return [code, r.status === "ok" ? r.data.bars.map((b) => b.close) : []] as const;
        }),
      );
      setSparks((prev) => ({ ...prev, ...Object.fromEntries(results) }));
    };
    void load();
    // 只在清單變動時檢查缺少的走勢資料
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return sparks;
}

/** 摘要指標列：追蹤檔數、上漲／下跌／平盤家數、法人合計買超家數 */
function SummaryStrip({ items }: { items: IDashboardItem[] }) {
  const changes = items.map((x) => x.realtime?.change ?? null).filter((c): c is number => c !== null);
  const up = changes.filter((c) => c > 0).length;
  const down = changes.filter((c) => c < 0).length;
  const flat = changes.filter((c) => c === 0).length;
  const instBuy = items.filter((x) => (x.afterHours?.institutional?.total ?? 0) > 0).length;

  const stats = [
    { label: "追蹤檔數", value: items.length, tone: "text-[var(--text-primary)]", hint: "檔" },
    { label: "上漲", value: up, tone: "text-[var(--up)]", hint: "檔" },
    { label: "下跌", value: down, tone: "text-[var(--down)]", hint: "檔" },
    { label: "平盤", value: flat, tone: "text-[var(--text-secondary)]", hint: "檔" },
    { label: "法人買超", value: instBuy, tone: "text-[var(--text-primary)]", hint: `／${items.length} 檔` },
  ];

  return (
    <dl className="card mb-6 grid grid-cols-2 divide-[var(--border)] sm:grid-cols-5 sm:divide-x">
      {stats.map((s) => (
        <div key={s.label} className="px-5 py-4">
          <dt className="text-xs font-medium text-[var(--text-secondary)]">{s.label}</dt>
          <dd className="mt-1 flex items-baseline gap-1">
            <span className={`num text-2xl font-bold ${s.tone}`}>{s.value}</span>
            <span className="text-xs text-[var(--text-tertiary)]">{s.hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function CardSkeleton() {
  return (
    <div className="card space-y-3 p-5" aria-hidden="true">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton h-8 w-32" />
      <div className="skeleton h-11 w-full" />
      <div className="skeleton h-3 w-full" />
      <div className="skeleton h-3 w-3/4" />
    </div>
  );
}

function StockCard({ item, spark, onRemove }: { item: IDashboardItem; spark: number[] | undefined; onRemove: () => void }) {
  const { info, realtime: rt, afterHours: ah } = item;
  const inst = ah?.institutional;
  const val = ah?.valuation;

  return (
    <div className="card card-interactive group relative flex flex-col">
      <Link
        href={`/stock/${info.code}`}
        className="flex flex-1 flex-col rounded-t-2xl p-5 pb-4 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--accent-ring)]"
      >
        <div className="pr-7">
          <div className="truncate text-[0.95rem] font-semibold text-[var(--text-primary)]">{info.name}</div>
          <div className="meta mt-0.5">
            <span className="num">{info.code}</span>・{info.market === "tpex" ? "上櫃" : "上市"}
          </div>
        </div>

        <div className="mt-4">
          <div className="num text-[1.75rem] font-bold leading-none text-[var(--text-primary)]">
            {rt?.price != null ? fmtNum(rt.price) : "—"}
          </div>
          <div className="mt-2 min-h-6">
            <ChangeBadge change={rt?.change ?? null} percent={rt?.changePercent ?? null} size="sm" />
          </div>
        </div>

        <div className="mt-3">
          <Sparkline values={spark ?? []} label={`${info.name} 近一個多月收盤價走勢`} height={48} />
          <div className="meta mt-1">近 {SPARK_DAYS} 天收盤</div>
        </div>

        <dl className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-[0.8125rem]">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">
              法人合計
              {inst && (
                <span className="ml-1.5 rounded bg-[var(--surface-2)] px-1 py-px text-[0.6875rem] text-[var(--text-tertiary)]">
                  {inst.isToday ? "今日" : inst.date.slice(5).replace("-", "/")}
                </span>
              )}
            </dt>
            <dd className={`num font-semibold ${inst ? signColor(inst.total) : "text-[var(--text-tertiary)]"}`}>
              {inst ? fmtSignedLots(inst.total) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">即時本益比</dt>
            <dd className="num font-semibold text-[var(--text-primary)]">
              {val?.livePe != null ? `${fmtNum(val.livePe)} 倍` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">殖利率</dt>
            <dd className="num font-semibold text-[var(--text-primary)]">
              {val?.dividendYield != null ? `${fmtNum(val.dividendYield)}%` : "—"}
            </dd>
          </div>
        </dl>
        {item.errors.length > 0 && (
          <p className="meta mt-3" title={item.errors.join("；")}>
            ⚠ 部分資料未取得
          </p>
        )}
      </Link>
      <div className="px-5 pb-5">
        <AiAnalyzeButton code={info.code} name={info.name} />
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`從追蹤清單移除 ${info.name}`}
        title="移除追蹤"
        className="absolute right-3 top-3.5 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-tertiary)] opacity-0 transition hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--accent-ring)] group-hover:opacity-100 max-sm:opacity-100"
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function ComparisonTable({ items }: { items: IDashboardItem[] }) {
  const instDate = items.find((x) => x.afterHours?.institutional)?.afterHours?.institutional;

  return (
    <section className="card card-pad mt-8">
      <SectionHeader
        eyebrow="Institutional & Valuation"
        title="三大法人買賣超與本益比"
        right={
          <span className="meta">
            法人單位：張
            {instDate && `・${instDate.isToday ? "今日資料" : `${instDate.date}（今日尚未公布）`}`}
          </span>
        }
      />
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[880px] text-right text-sm">
          <thead>
            <tr className="text-xs text-[var(--text-tertiary)]">
              <th className="px-2 pb-3 text-left font-medium">股票</th>
              <th className="px-2 pb-3 font-medium">成交價</th>
              <th className="px-2 pb-3 font-medium">漲跌幅</th>
              <th className="px-2 pb-3 font-medium">外資</th>
              <th className="px-2 pb-3 font-medium">投信</th>
              <th className="px-2 pb-3 font-medium">自營商</th>
              <th className="px-2 pb-3 font-medium">合計</th>
              <th className="px-2 pb-3 font-medium">即時本益比</th>
              <th className="px-2 pb-3 font-medium">本益比（官方）</th>
              <th className="px-2 pb-3 font-medium">殖利率</th>
              <th className="px-2 pb-3 font-medium">股價淨值比</th>
            </tr>
          </thead>
          <tbody className="num text-[var(--text-primary)]">
            {items.map(({ info, realtime: rt, afterHours: ah }) => {
              const inst = ah?.institutional;
              const val = ah?.valuation;
              const pct = rt?.changePercent ?? null;
              return (
                <tr key={info.code} className="border-t border-[var(--border)] transition-colors hover:bg-[var(--surface-2)]">
                  <td className="px-2 py-3 text-left">
                    <Link href={`/stock/${info.code}`} className="group inline-flex items-baseline gap-2">
                      <span className="font-semibold group-hover:text-[var(--accent)]">{info.name}</span>
                      <span className="text-xs text-[var(--text-tertiary)]">{info.code}</span>
                    </Link>
                  </td>
                  <td className="px-2 py-3 font-semibold">{rt?.price != null ? fmtNum(rt.price) : "—"}</td>
                  <td className={`px-2 py-3 ${pct === null ? "" : signColor(pct)}`}>
                    {pct === null ? "—" : `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${fmtNum(Math.abs(pct))}%`}
                  </td>
                  {inst ? (
                    [inst.foreign, inst.trust, inst.dealer, inst.total].map((v, i) => (
                      <td key={i} className={`px-2 py-3 ${signColor(v)} ${i === 3 ? "font-bold" : ""}`}>
                        {v > 0 ? "+" : v < 0 ? "−" : ""}
                        {fmtNum(Math.abs(v), 0)}
                      </td>
                    ))
                  ) : (
                    <td colSpan={4} className="px-2 py-3 text-[var(--text-tertiary)]">
                      —
                    </td>
                  )}
                  <td className="px-2 py-3 font-bold">{val?.livePe != null ? fmtNum(val.livePe) : "—"}</td>
                  <td className="px-2 py-3 text-[var(--text-secondary)]">{val?.pe != null ? fmtNum(val.pe) : "—"}</td>
                  <td className="px-2 py-3">{val?.dividendYield != null ? `${fmtNum(val.dividendYield)}%` : "—"}</td>
                  <td className="px-2 py-3">{val?.pb != null ? fmtNum(val.pb) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="meta mt-4">
        即時本益比＝即時價 ÷ 近四季 EPS（由官方本益比反推）・資料來源：證交所 MIS／T86／BWIBBU、櫃買中心
      </p>
    </section>
  );
}
