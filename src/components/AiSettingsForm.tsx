"use client";

import { useState } from "react";
import { callApi } from "./api";
import { ErrorNotice, SectionHeader } from "./ui";
import { maskKey, useAiSettings } from "./useAiSettings";
import { looksLikeOpenAiKey, OPENAI_KEY_HEADER, type IAiModel } from "@/lib/ai/types";

type Check = { status: "idle" } | { status: "checking" } | { status: "error"; error: string } | { status: "ok"; models: IAiModel[] };

/** OpenAI BYOK 設定：輸入 Key → 向 OpenAI 驗證並列出可用模型 → 選模型 → 存到 localStorage */
export default function AiSettingsForm() {
  const { settings, hydrated, ready, save, clear } = useAiSettings();
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [check, setCheck] = useState<Check>({ status: "idle" });
  const [model, setModel] = useState("");
  const [saved, setSaved] = useState(false);

  /** 沒輸入新 Key 時，沿用已儲存的 Key（例如只想換模型） */
  const effectiveKey = keyInput.trim() || settings.apiKey;

  const verify = async () => {
    setSaved(false);
    if (!looksLikeOpenAiKey(effectiveKey)) {
      setCheck({ status: "error", error: "API Key 格式不正確，應以 sk- 開頭" });
      return;
    }
    setCheck({ status: "checking" });
    const r = await callApi<IAiModel[]>("/api/ai/models", { headers: { [OPENAI_KEY_HEADER]: effectiveKey } });
    if (r.status !== "ok") {
      setCheck({ status: "error", error: r.status === "error" ? r.error : "驗證失敗" });
      return;
    }
    if (r.data.length === 0) {
      setCheck({ status: "error", error: "這把 Key 沒有可用的文字模型" });
      return;
    }
    setCheck({ status: "ok", models: r.data });
    // 預設：沿用已存的模型；否則優先選便宜快速的 mini 模型（不含日期快照版），再不然選最新的
    const preferred = r.data.find((m) => /mini$/i.test(m.id)) ?? r.data.find((m) => /mini/i.test(m.id)) ?? r.data[0];
    setModel(r.data.some((m) => m.id === settings.model) ? settings.model : preferred.id);
  };

  const onSave = () => {
    if (check.status !== "ok" || !model) return;
    save({ apiKey: effectiveKey, model });
    setKeyInput("");
    setShowKey(false);
    setCheck({ status: "idle" });
    setSaved(true);
  };

  const onClear = () => {
    clear();
    setKeyInput("");
    setCheck({ status: "idle" });
    setModel("");
    setSaved(false);
  };

  return (
    <section className="card card-pad mt-8">
      <SectionHeader
        eyebrow="AI Analysis · BYOK"
        title="OpenAI API Key"
        right={
          hydrated && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                ready ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface-2)] text-[var(--text-secondary)]"
              }`}
            >
              {ready ? "已設定" : "尚未設定"}
            </span>
          )
        }
      />

      {hydrated && ready && (
        <dl className="mb-6 grid gap-2.5 sm:grid-cols-2">
          <div className="tile">
            <dt className="text-xs text-[var(--text-secondary)]">目前的 Key</dt>
            <dd className="num mt-1 font-semibold text-[var(--text-primary)]">{maskKey(settings.apiKey)}</dd>
          </div>
          <div className="tile">
            <dt className="text-xs text-[var(--text-secondary)]">目前的模型</dt>
            <dd className="num mt-1 font-semibold text-[var(--text-primary)]">{settings.model}</dd>
          </div>
        </dl>
      )}

      <label htmlFor="openai-key" className="text-sm font-semibold text-[var(--text-primary)]">
        {ready ? "更換 API Key（留空則沿用目前的 Key）" : "API Key"}
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="openai-key"
          type={showKey ? "text" : "password"}
          value={keyInput}
          onChange={(e) => {
            setKeyInput(e.target.value);
            setCheck({ status: "idle" });
            setSaved(false);
          }}
          placeholder="sk-..."
          autoComplete="off"
          spellCheck={false}
          className="input num flex-1 !pl-3.5"
        />
        <button type="button" className="btn btn-secondary" onClick={() => setShowKey((v) => !v)} aria-pressed={showKey}>
          {showKey ? "隱藏" : "顯示"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void verify()}
          disabled={check.status === "checking" || (!keyInput.trim() && !settings.apiKey)}
        >
          {check.status === "checking" ? "驗證中…" : "驗證並載入模型"}
        </button>
        {hydrated && settings.apiKey && (
          <button type="button" className="btn btn-secondary" onClick={onClear}>
            清除已儲存的 Key
          </button>
        )}
      </div>

      {check.status === "error" && (
        <div className="mt-4">
          <ErrorNotice>{check.error}</ErrorNotice>
        </div>
      )}

      {check.status === "ok" && (
        <div className="mt-6 border-t border-[var(--border)] pt-6">
          <p className="text-sm text-[var(--text-secondary)]">
            <span className="mr-1 text-[var(--accent)]">✓</span>Key 有效，可使用 <span className="num">{check.models.length}</span> 個模型
          </p>
          <label htmlFor="openai-model" className="mt-4 block text-sm font-semibold text-[var(--text-primary)]">
            分析使用的模型
          </label>
          <select
            id="openai-model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="input num mt-2 !pl-3.5"
          >
            {check.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
              </option>
            ))}
          </select>
          <p className="meta mt-2">依發布時間由新到舊排列；較小的模型（如名稱含 mini）通常較便宜也較快。</p>
          <button type="button" className="btn btn-primary mt-4" onClick={onSave}>
            儲存設定
          </button>
        </div>
      )}

      {saved && (
        <p role="status" className="mt-4 text-sm text-[var(--text-secondary)]">
          <span className="mr-1 text-[var(--accent)]">✓</span>已儲存，到個股頁就能使用 AI 分析。
        </p>
      )}

      <div className="tile mt-8 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">你的 Key 如何被使用</p>
        <p>・只儲存在這台裝置瀏覽器的 localStorage，本站伺服器與資料庫都不保存。</p>
        <p>・按下「AI 分析」時，Key 會隨該次請求送到本站後端，再由後端呼叫 OpenAI；用完即丟，不寫入紀錄。</p>
        <p>・費用由你的 OpenAI 帳戶支付。在共用電腦上使用後，建議按「清除已儲存的 Key」。</p>
      </div>
    </section>
  );
}
