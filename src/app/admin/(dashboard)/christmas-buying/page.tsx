import type { Metadata } from "next";
import { AlertCircle, Download } from "lucide-react";
import PendingLink from "../pending-link";
import { FIRST_ORDER_YEAR } from "@/lib/woocommerce/orders";
import { currentYear, loadChristmasBuyingList, parseYear } from "@/lib/christmas-buying";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Christmas Buying List",
};

function yearHref(year: number): string {
  return year === currentYear() ? "/admin/christmas-buying" : `/admin/christmas-buying?year=${year}`;
}

const money = (value: number) => `£${value.toFixed(2)}`;

export default async function ChristmasBuyingPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const year = parseYear((await searchParams).year);
  const { current, rows, orderCount, totalUnits, totalEstimatedKg, totalValue, loadError } = await loadChristmasBuyingList(year);

  return (
    <div className="print:p-0">
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">Christmas buying list</h1>
          <p className="mt-1 max-w-3xl text-sm text-text-light">
            {current
              ? "Unfulfilled paid Christmas orders grouped by product, preparation and size. Use this to speak to suppliers and set aside stock; it does not alter inventory."
              : `Completed Christmas orders from ${year}. Kept for reference and comparison; these orders have already been fulfilled.`}
          </p>
        </div>
        {!loadError && (
          <a
            href={`/api/admin/christmas-buying/pdf?year=${year}`}
            className="inline-flex items-center gap-2 bg-navy px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-navy/90"
            style={{ borderRadius: "6px" }}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </a>
        )}
      </div>

      <nav className="mt-4 flex flex-wrap gap-1.5 print:hidden" aria-label="Christmas orders by year">
        {Array.from({ length: currentYear() - FIRST_ORDER_YEAR + 1 }, (_, index) => currentYear() - index).map((y) => (
          <PendingLink
            key={y}
            href={yearHref(y)}
            aria-current={y === year ? "page" : undefined}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${y === year ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
          >
            {y}
          </PendingLink>
        ))}
      </nav>

      {loadError ? (
        <div className="mt-6 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800 print:hidden" style={{ borderRadius: "8px" }}>
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">The buying list could not be loaded.</p>
            <p className="mt-1">{loadError}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:mt-3 print:grid-cols-4">
            {[
              ["Chri\u200bstmas orders", orderCount.toLocaleString("en-GB")],
              ["Total units", totalUnits.toLocaleString("en-GB")],
              ["Estimated weight", totalEstimatedKg > 0 ? `${totalEstimatedKg.toFixed(1)} kg` : "-"],
              ["Ordered value", money(totalValue)],
            ].map(([label, value]) => (
              <div key={label} className="border border-border bg-white p-4 shadow-sm print:shadow-none" style={{ borderRadius: "10px" }}>
                <p className="text-xs font-semibold tracking-wider text-text-light uppercase">{label}</p>
                <p className="mt-1 font-serif text-2xl font-bold text-navy">{value}</p>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-text-light">
            {current
              ? "Includes paid Christmas orders currently awaiting capture or being prepared. Completed orders are excluded."
              : `Completed Christmas orders from ${year}. Refunded orders are excluded.`} Weight is the customer&apos;s selected estimated weight multiplied by quantity where supplied; quantities are the reliable figure.
          </p>

          <div className="mt-4 overflow-x-auto border border-border bg-white shadow-sm" style={{ borderRadius: "12px" }}>
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-cream">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-text-light">Product</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-text-light">Preparation / size</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-text-light">Units</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-text-light">Est. kg</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-text-light">Value</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-text-light">Orders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-text-light">
                      {current ? "No unfinished Christmas orders at the moment." : `No completed Christmas orders recorded for ${year}.`}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.key} className="align-top">
                      <td className="px-4 py-3 font-medium text-navy">{row.product}</td>
                      <td className="px-4 py-3">
                        {row.preparation && <p className="text-text-dark">{row.preparation}</p>}
                        {row.specification && <p className="mt-0.5 text-xs text-text-light">{row.specification}</p>}
                        {!row.preparation && !row.specification && <span className="text-text-light">-</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-navy">{row.quantity}</td>
                      <td className="px-4 py-3 text-right text-text-dark">{row.weightLines > 0 ? row.estimatedKg.toFixed(2) : "-"}</td>
                      <td className="px-4 py-3 text-right text-text-dark">{money(row.value)}</td>
                      <td className="max-w-64 px-4 py-3 text-xs leading-5 text-text-light">
                        {[...row.orders].sort((a, b) => Number(a) - Number(b)).map((order) => `#${order}`).join(", ")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot className="bg-cream/60 font-semibold text-navy">
                  <tr>
                    <td className="px-4 py-3" colSpan={2}>Total</td>
                    <td className="px-4 py-3 text-right">{totalUnits}</td>
                    <td className="px-4 py-3 text-right">{totalEstimatedKg > 0 ? totalEstimatedKg.toFixed(2) : "-"}</td>
                    <td className="px-4 py-3 text-right">{money(totalValue)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </div>
  );
}
