import type { Metadata } from "next";
import AiSettingsForm from "@/components/AiSettingsForm";
import { SITE_NAME } from "@/components/ui";

export const metadata: Metadata = { title: `設定｜${SITE_NAME}` };

export default function SettingsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="eyebrow">Settings</p>
      <h1 className="mt-1.5 text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)]">設定</h1>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)]">設定 AI 分析使用的 OpenAI API Key 與模型。</p>
      <AiSettingsForm />
    </div>
  );
}
