import { looksLikeOpenAiKey, OPENAI_KEY_HEADER } from "./types";

/** 從 header 取出使用者的 OpenAI API Key（BYOK）；格式不符回傳 null。Key 不可寫入任何紀錄。 */
export const readUserKey = (headers: Headers): string | null => {
  const key = (headers.get(OPENAI_KEY_HEADER) ?? "").trim();
  return looksLikeOpenAiKey(key) ? key : null;
};

/** 模型名稱只允許英數與 . _ : - */
export const isValidModelId = (model: string): boolean => /^[A-Za-z0-9._:\-]{1,100}$/.test(model);

export const missingKeyResponse = (): Response =>
  Response.json({ ok: false, error: "尚未設定 OpenAI API Key，請先到「設定」輸入" }, { status: 401 });
