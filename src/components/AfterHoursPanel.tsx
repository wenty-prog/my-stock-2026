"use client";

import { fmtNum, fmtSignedLots } from "./charts/shared";
import StatusPill from "./StatusPill";
import { nextPollDelay, pollingLabel, usePolling } from "./usePolling";
import { ErrorNotice, SectionHeader } from "./ui";
import type { IAfterHoursData } from "@/lib/stock/types";

export const signColor = (n: number) =>
  n > 0 ? "text-[var(--up)]" : n < 0 ? "text-[var(--down)]" : "text-[var(--text-secondary)]";

/** 個股頁：三大法人買賣超＋本益比，自動輪詢，今日盤後資料公布後停止 */
export default function AfterHoursPanel({ code }: { code: string }) {
  const { state, delay, updatedAt } = usePolling<IAfterHoursData>(`/api/stocks/after-hours?code=${code}`, (d) =>
    nextPollDelay(d.session, d.finalForToday),
  );

  return (
    <section className="card card-pad mt-6">
      <SectionHeader
        eyebrow="Institutional & Valuation"
        title="三大法人與本益比"
        right={
          state.status === "ok" && (
            <StatusPill live={delay !== null} text={pollingLabel(state.data.session, delay, state.data.finalForToday)} />
          )
        }
      />

      {state.status === "loading" && <p className="text-[var(--text-secondary)]">載入中…</p>}
      {state.status === "error" && <ErrorNotice>載入失敗：{state.error}</ErrorNotice>}
      {state.status === "ok" && <AfterHoursBody d={state.data} updatedAt={updatedAt} />}
    </section>
  );
}

function AfterHoursBody({ d, updatedAt }: { d: IAfterHoursData; updatedAt: string }) {
  const inst = d.institutional;
  const val = d.valuation;

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <div className="mb-2 text-sm text-[var(--text-secondary)]">
            三大法人買賣超
            {inst && (
              <span className="ml-2">
                {inst.date}
                {inst.isToday ? "（今日）" : "（今日尚未公布，顯示最近一日）"}
              </span>
            )}
          </div>
          {inst ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ["外資", inst.foreign],
                  ["投信", inst.trust],
                  ["自營商", inst.dealer],
                  ["合計", inst.total],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="tile">
                  <dt className="text-xs text-[var(--text-secondary)]">{k}</dt>
                  <dd className={`whitespace-nowrap text-sm font-semibold tabular-nums ${signColor(v)}`}>
                    {v > 0 ? "▲" : v < 0 ? "▼" : ""} {fmtSignedLots(v)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">查無三大法人資料</p>
          )}
        </div>

        <div>
          <div className="mb-2 text-sm text-[var(--text-secondary)]">
            估值{val && <span className="ml-2">官方資料 {val.date}</span>}
          </div>
          {val ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  ["即時本益比", val.livePe, "倍"],
                  ["本益比（官方）", val.pe, "倍"],
                  ["近四季 EPS（推算）", val.eps, "元"],
                  ["殖利率", val.dividendYield, "%"],
                  ["股價淨值比", val.pb, "倍"],
                ] as const
              ).map(([k, v, unit]) => (
                <div key={k} className="tile">
                  <dt className="text-xs text-[var(--text-secondary)]">{k}</dt>
                  <dd className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {v !== null ? `${fmtNum(v)} ${unit}` : "—"}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">無本益比資料（ETF 或虧損公司）</p>
          )}
        </div>
      </div>

      {d.warnings.length > 0 && (
        <p className="meta mt-4">⚠ 部分資料未取得：{d.warnings.join("；")}</p>
      )}
      <p className="meta mt-5">
        本機 {updatedAt} 更新・即時本益比＝即時價 ÷ 近四季 EPS（由官方本益比反推）・資料來源：證交所 T86／BWIBBU、櫃買中心
      </p>
    </>
  );
}
