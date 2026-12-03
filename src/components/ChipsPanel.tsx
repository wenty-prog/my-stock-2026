"use client";

import { useEffect, useMemo, useState } from "react";
import { callApi, type LoadState } from "./api";
import MiniLineChart from "./charts/MiniLineChart";
import NetBarChart from "./charts/NetBarChart";
import { fmtCompact, fmtNum, fmtSignedLots } from "./charts/shared";
import { ErrorNotice, SectionHeader } from "./ui";
import type { IStockChips } from "@/lib/stock/types";

const signColor = (n: number) =>
  n > 0 ? "text-[var(--up)]" : n < 0 ? "text-[var(--down)]" : "text-[var(--text-secondary)]";

/** 籌碼面：三大法人買賣超、融資融券餘額、外資持股比例（近 3 個月） */
export default function ChipsPanel({ code }: { code: string }) {
  const [state, setState] = useState<LoadState<IStockChips>>({ status: "loading" });

  useEffect(() => {
    const load = async () => setState(await callApi<IStockChips>(`/api/finmind/chips?code=${code}&days=92`));
    void load();
  }, [code]);

  const series = useMemo(() => {
    if (state.status !== "ok") return null;
    const { institutional, margin, foreignHolding } = state.data;
    const pick = (k: "foreign" | "trust" | "dealer") => institutional.map((d) => ({ date: d.date, value: d[k] }));
    const all = institutional.flatMap((d) => [d.foreign, d.trust, d.dealer]);
    return {
      foreign: pick("foreign"),
      trust: pick("trust"),
      dealer: pick("dealer"),
      // 三張小圖共用同一個 Y 軸範圍，才能互相比較大小
      instDomain: { lo: Math.min(0, ...all), hi: Math.max(0, ...all) },
      marginBal: margin.map((d) => ({ date: d.date, value: d.marginBalance })),
      shortBal: margin.map((d) => ({ date: d.date, value: d.shortBalance })),
      holding: foreignHolding.map((d) => ({ date: d.date, value: d.ratio })),
      latest: institutional[institutional.length - 1],
    };
  }, [state]);

  return (
    <section className="card card-pad mt-6">
      <SectionHeader eyebrow="Chip Analysis" title="籌碼面" right={<span className="meta">近 3 個月・單位：張</span>} />

      {state.status === "loading" && <p className="text-[var(--text-secondary)]">載入籌碼資料中…</p>}
      {state.status === "error" && <ErrorNotice>籌碼資料載入失敗：{state.error}</ErrorNotice>}

      {state.status === "ok" && series && (
        <>
          {state.data.warnings.length > 0 && (
            <p className="tile mb-4 text-xs text-[var(--text-secondary)]">
              部分資料未取得：{state.data.warnings.join("；")}
            </p>
          )}

          {/* 最新一日三大法人摘要 */}
          {series.latest && (
            <div className="mb-5">
              <div className="mb-2 text-sm text-[var(--text-secondary)]">{series.latest.date} 三大法人買賣超</div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["外資", series.latest.foreign],
                    ["投信", series.latest.trust],
                    ["自營商", series.latest.dealer],
                    ["合計", series.latest.total],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="tile">
                    <dt className="text-xs text-[var(--text-secondary)]">{k}</dt>
                    <dd className={`text-lg font-semibold tabular-nums ${signColor(v)}`}>
                      {v > 0 ? "▲" : v < 0 ? "▼" : ""} {fmtSignedLots(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-3">
            <NetBarChart title="外資" data={series.foreign} domain={series.instDomain} />
            <NetBarChart title="投信" data={series.trust} domain={series.instDomain} />
            <NetBarChart title="自營商" data={series.dealer} domain={series.instDomain} />
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <MiniLineChart
              title="融資餘額"
              data={series.marginBal}
              format={(v) => `${fmtNum(v, 0)} 張`}
              axisFormat={fmtCompact}
            />
            <MiniLineChart
              title="融券餘額"
              data={series.shortBal}
              format={(v) => `${fmtNum(v, 0)} 張`}
              axisFormat={fmtCompact}
            />
            <MiniLineChart
              title="外資持股比例"
              data={series.holding}
              format={(v) => `${fmtNum(v)}%`}
              axisFormat={(v) => `${fmtNum(v, 1)}%`}
            />
          </div>

          <details className="mt-5 text-sm">
            <summary className="cursor-pointer text-[var(--text-secondary)]">以表格檢視（{state.data.institutional.length} 筆）</summary>
            <div className="mt-2 max-h-72 overflow-auto">
              <table className="w-full text-right tabular-nums">
                <thead className="sticky top-0 bg-[var(--surface-1)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-1 text-left font-normal">日期</th>
                    <th className="font-normal">外資</th>
                    <th className="font-normal">投信</th>
                    <th className="font-normal">自營商</th>
                    <th className="font-normal">合計</th>
                    <th className="font-normal">融資餘額</th>
                    <th className="font-normal">融券餘額</th>
                    <th className="font-normal">外資持股</th>
                  </tr>
                </thead>
                <tbody className="text-[var(--text-primary)]">
                  {[...state.data.institutional].reverse().map((d) => {
                    const m = state.data.margin.find((x) => x.date === d.date);
                    const h = state.data.foreignHolding.find((x) => x.date === d.date);
                    return (
                      <tr key={d.date} className="border-t border-[var(--grid)]">
                        <td className="py-1 text-left">{d.date}</td>
                        {[d.foreign, d.trust, d.dealer, d.total].map((v, i) => (
                          <td key={i} className={signColor(v)}>
                            {fmtNum(v, 0)}
                          </td>
                        ))}
                        <td>{m ? fmtNum(m.marginBalance, 0) : "—"}</td>
                        <td>{m ? fmtNum(m.shortBalance, 0) : "—"}</td>
                        <td>{h ? `${fmtNum(h.ratio)}%` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          <p className="meta mt-3">資料來源：FinMind</p>
        </>
      )}
    </section>
  );
}
