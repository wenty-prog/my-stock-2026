import { Suspense } from "react";
import Link from "next/link";
import StockDashboard from "@/components/StockDashboard";
import { findStock } from "@/lib/stock/stockList";
import { isValidStockCode } from "@/lib/stock/types";

/** /stock/2330：個股頁。params 屬於執行期資料，依 Cache Components 規範包在 Suspense 內 */
export default function StockPage({ params }: PageProps<"/stock/[code]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6">
          <div className="skeleton h-6 w-40" />
          <div className="skeleton h-64 w-full rounded-2xl" />
        </div>
      }
    >
      {params.then(({ code }) => (
        <StockContent code={decodeURIComponent(code).trim().toUpperCase()} />
      ))}
    </Suspense>
  );
}

async function StockContent({ code }: { code: string }) {
  const info = isValidStockCode(code) ? await findStock(code) : null;

  if (!info) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <div className="card card-pad text-center">
          <p className="eyebrow">Not Found</p>
          <p className="mt-2 text-lg font-semibold text-[var(--text-primary)]">找不到股票代號「{code}」</p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">目前支援上市、上櫃股票與 ETF，請用上方搜尋框查詢。</p>
          <Link href="/" className="btn btn-primary mt-6">
            回到儀表板
          </Link>
        </div>
      </div>
    );
  }

  // key 讓切換股票時整個看板重新掛載，不會殘留上一檔的資料
  return <StockDashboard key={info.code} info={info} />;
}
