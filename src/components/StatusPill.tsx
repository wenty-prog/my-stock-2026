/** 輪詢狀態標籤：輪詢中顯示有光暈的跳動圓點 */
export default function StatusPill({ live, text }: { live: boolean; text: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
        live
          ? "border-[var(--accent-soft)] bg-[var(--accent-soft)] text-[var(--accent)]"
          : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)]"
      }`}
    >
      <span className="relative flex h-2 w-2">
        {live && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60 motion-reduce:animate-none" />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${live ? "bg-[var(--accent)]" : "bg-[var(--text-tertiary)]"}`} />
      </span>
      {text}
    </span>
  );
}
