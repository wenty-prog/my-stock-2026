import { fetchErrorDetail } from "@/lib/stock/cache";
import { fail, isRecord, ok, type Result } from "@/lib/stock/types";
import type { IAiModel } from "./types";

/*
 * OpenAI REST API（直接用 fetch，不另外安裝 SDK）。
 * API Key 由使用者提供（BYOK），只在這次請求中使用，不寫入任何紀錄或儲存。
 */
const OPENAI_BASE = "https://api.openai.com/v1";
/** 推理型模型可能要想一陣子，給足時間 */
const TIMEOUT_MS = 180_000;

/** OpenAI 回傳的錯誤原文（給重試判斷用） */
type OpenAiFailure = { ok: false; error: string; status: number; rawMessage: string; rawParam: string };

/** 把 OpenAI 的錯誤轉成使用者看得懂的中文訊息（附上 OpenAI 原文方便排查） */
async function toOpenAiError(res: Response): Promise<OpenAiFailure> {
  const body: unknown = await res.json().catch(() => null);
  const err = isRecord(body) && isRecord(body.error) ? body.error : null;
  const msg = err && typeof err.message === "string" ? err.message : "";
  const code = err && typeof err.code === "string" ? err.code : "";
  const param = err && typeof err.param === "string" ? err.param : "";
  const r = toFriendly(res.status, code, msg);
  // 只記錄狀態與 OpenAI 的錯誤訊息，絕不記錄 API Key
  console.error(`[openai] HTTP ${res.status} ${code} ${msg.slice(0, 300)}`);
  return { ...r, rawMessage: msg, rawParam: param };
}

function toFriendly(status: number, code: string, msg: string): { ok: false; error: string; status: number } {
  const fail = (error: string, s: number) => ({ ok: false as const, error, status: s });
  const detail = msg ? `（OpenAI：${msg.slice(0, 200)}）` : "";

  if (status === 401) return fail("OpenAI API Key 無效或已被停用，請到「設定」重新輸入", 401);
  if (status === 403) return fail(`這把 API Key 沒有使用此模型的權限，請到「設定」換一個模型${detail}`, 403);
  if (status === 404 || code === "model_not_found") return fail(`這個模型無法使用，請到「設定」換一個模型${detail}`, 400);
  if (status === 429) {
    return code === "insufficient_quota"
      ? fail("OpenAI 帳戶額度不足（或尚未綁定付款方式），請確認 OpenAI 帳單設定", 429)
      : fail("請求過於頻繁，請稍後再試", 429);
  }
  return fail(`OpenAI 錯誤（HTTP ${status}）${detail}`, 502);
}

async function openAiFetch(
  key: string,
  path: string,
  init?: { method: "POST"; body: unknown },
): Promise<{ ok: true; value: unknown } | OpenAiFailure> {
  let res: Response;
  try {
    res = await fetch(`${OPENAI_BASE}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        ...(init ? { "Content-Type": "application/json" } : {}),
      },
      body: init ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e: unknown) {
    const detail = fetchErrorDetail(e);
    const timeout = detail.includes("TimeoutError") || detail.includes("aborted");
    return {
      ok: false,
      error: timeout ? "OpenAI 超過 3 分鐘沒有回應，請換一個較快的模型（例如名稱含 mini 的）" : `無法連線到 OpenAI（${detail}）`,
      status: 504,
      rawMessage: "",
      rawParam: "",
    };
  }
  if (!res.ok) return toOpenAiError(res);
  const json: unknown = await res.json().catch(() => null);
  return json === null ? { ok: false, error: "OpenAI 回傳格式不符", status: 502, rawMessage: "", rawParam: "" } : { ok: true, value: json };
}

/** 不適合拿來做文字分析的模型（語音、影像、向量等） */
const NON_CHAT = /(audio|realtime|tts|transcribe|image|dall-e|whisper|embedding|moderation|search|instruct|babbage|davinci|computer-use|deep-research|codex|oss|-pro)/i;

/** 列出這把 Key 可用、適合文字分析的模型（新到舊）；也順便驗證 Key 是否有效 */
export async function listChatModels(key: string): Promise<Result<IAiModel[]>> {
  const raw = await openAiFetch(key, "/models");
  if (!raw.ok) return fail(raw.error, raw.status);
  if (!isRecord(raw.value) || !Array.isArray(raw.value.data)) return fail("OpenAI 模型清單格式不符");

  const models = raw.value.data
    .filter((m): m is { id: string; created: number } => isRecord(m) && typeof m.id === "string" && typeof m.created === "number")
    .filter((m) => /^(gpt-|o\d|chatgpt-)/i.test(m.id) && !NON_CHAT.test(m.id))
    .map((m) => ({ id: m.id, created: m.created }))
    .sort((a, b) => b.created - a.created);
  return ok(models);
}

/** 推理型模型（o 系列、gpt-5 系列）用較低的推理強度，回應快很多；gpt-5-chat 這類不支援的除外 */
const isReasoningModel = (model: string): boolean => /^(o\d|gpt-5)/i.test(model) && !/chat/i.test(model);

/** OpenAI 表示「這個模型只能用 Responses API」 */
const needsResponsesApi = (r: OpenAiFailure): boolean =>
  /v1\/responses|not a chat model|not supported in the v1\/chat\/completions/i.test(r.rawMessage);

/**
 * OpenAI 拒絕我們給的推理強度（例如 pro 模型不接受 low，或模型根本不支援這個參數）→ 拿掉參數、用模型預設值重試。
 * 以 400 錯誤的 param 欄位或訊息內容判斷。
 */
const rejectsReasoningEffort = (r: OpenAiFailure): boolean =>
  r.status === 400 &&
  (/reasoning/i.test(r.rawParam) || /reasoning[_ .]effort/i.test(r.rawMessage) || /'low' is not supported/i.test(r.rawMessage));

const parseJsonText = (content: string): Result<unknown> => {
  // 少數模型會包上 ```json 區塊，先去掉
  const text = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return fail("AI 回傳的不是有效的 JSON，請再試一次");
  }
};

async function viaChatCompletions(key: string, model: string, system: string, user: string, withEffort: boolean) {
  return openAiFetch(key, "/chat/completions", {
    method: "POST",
    body: {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      ...(withEffort ? { reasoning_effort: "low" } : {}),
    },
  });
}

async function viaResponses(key: string, model: string, system: string, user: string, withEffort: boolean) {
  return openAiFetch(key, "/responses", {
    method: "POST",
    body: {
      model,
      instructions: system,
      input: user,
      text: { format: { type: "json_object" } },
      ...(withEffort ? { reasoning: { effort: "low" } } : {}),
    },
  });
}

/** 從 Chat Completions 回應取出文字 */
function chatText(v: unknown): Result<string> {
  const choice: unknown = isRecord(v) && Array.isArray(v.choices) ? v.choices[0] : null;
  const message = isRecord(choice) && isRecord(choice.message) ? choice.message : null;
  if (message && typeof message.refusal === "string" && message.refusal) return fail(`AI 拒絕回答：${message.refusal}`, 422);
  const content = message && typeof message.content === "string" ? message.content : "";
  return content ? ok(content) : fail("AI 沒有回傳內容");
}

/** 從 Responses API 回應取出文字（output[].content[] 中 type 為 output_text 的部分） */
function responsesText(v: unknown): Result<string> {
  if (!isRecord(v) || !Array.isArray(v.output)) return fail("AI 沒有回傳內容");
  const parts: string[] = [];
  for (const item of v.output) {
    if (!isRecord(item) || !Array.isArray(item.content)) continue;
    for (const c of item.content) {
      if (isRecord(c) && c.type === "refusal" && typeof c.refusal === "string") return fail(`AI 拒絕回答：${c.refusal}`, 422);
      if (isRecord(c) && c.type === "output_text" && typeof c.text === "string") parts.push(c.text);
    }
  }
  return parts.length > 0 ? ok(parts.join("")) : fail("AI 沒有回傳內容（可能是輸出長度不足，請換一個模型再試）");
}

/**
 * 要求模型回傳 JSON 物件。
 * 先走 Chat Completions；若 OpenAI 表示此模型只支援 Responses API，自動改走 Responses API；
 * 若模型不接受 reasoning_effort，自動拿掉再試一次。
 */
export async function chatJson(key: string, model: string, system: string, user: string): Promise<Result<unknown>> {
  let effort = isReasoningModel(model);
  let raw = await viaChatCompletions(key, model, system, user, effort);
  if (!raw.ok && effort && rejectsReasoningEffort(raw)) {
    effort = false;
    raw = await viaChatCompletions(key, model, system, user, false);
  }
  if (raw.ok) {
    const text = chatText(raw.value);
    return text.ok ? parseJsonText(text.value) : text;
  }
  if (!needsResponsesApi(raw)) return fail(raw.error, raw.status);

  let r2 = await viaResponses(key, model, system, user, effort);
  if (!r2.ok && effort && rejectsReasoningEffort(r2)) r2 = await viaResponses(key, model, system, user, false);
  if (!r2.ok) return fail(r2.error, r2.status);
  const text = responsesText(r2.value);
  return text.ok ? parseJsonText(text.value) : text;
}
