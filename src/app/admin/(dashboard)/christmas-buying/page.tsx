import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import PendingLink from "../pending-link";
import { FIRST_ORDER_YEAR, listCompletedOrdersForYear, listPendingCaptureOrders, listProcessingOrders } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Christmas Buying List",
};

function currentYear() {
  return new Date().getFullYear();
}

function parseYear(raw: string | string[] | undefined): number {
  const value = Number.parseInt((Array.isArray(raw) ? raw[0] : raw) ?? "", 10);
  return value >= FIRST_ORDER_YEAR && value <= currentYear() ? value : currentYear();
}

function yearHref(year: number): string {
  return year === currentYear() ? "/admin/christmas-buying" : `/admin/christmas-buying?year=${year}`;
}

function isChristmasCompleted(order: WooOrder): boolean {
  return order.status === "completed" && isChristmas(order);
}

type Line = WooOrder["line_items"][number];

type BuyingRow = {
  key: string;
  product: string;
  preparation: string;
  specification: string;
  quantity: number;
  estimatedKg: number;
  weightLines: number;
  value: number;
  orders: Set<string>;
};

const money = (value: number) => `£${value.toFixed(2)}`;

function metaValue(order: WooOrder, key: string): string {
  const value = order.meta_data.find((item) => item.key === key)?.value;
  return value == null ? "" : String(value);
}

function lineMeta(line: Line, key: string): string {
  const value = line.meta_data.find((item) => item.key === key)?.value;
  return value == null ? "" : String(value);
}

function isChristmas(order: WooOrder): boolean {
  return metaValue(order, "_checkout_is_christmas") === "true";
}

function humaniseKey(key: string): string {
  return key
    .replace(/[-_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function lineSpecification(line: Line): string {
  return line.meta_data
    .filter((item) => {
      const key = item.key.toLowerCase();
      return (
        !key.startsWith("_") &&
        item.key !== "Preparation" &&
        item.key !== "Unit price applied" &&
        item.key !== "Weight (estimated)"
      );
    })
    .map((item) => `${humaniseKey(item.key)}: ${String(item.value)}`)
    .join(" · ");
}

function parseWeightKg(value: string): number | null {
  const match = value.match(/[\d.]+/);
  if (!match) return null;
  const kg = Number(match[0]);
  return Number.isFinite(kg) ? kg : null;
}

function parsePrice(value: string): number {
  const n = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function buildRows(orders: WooOrder[]): BuyingRow[] {
  const rows = new Map<string, BuyingRow>();

  for (const order of orders) {
    for (const line of order.line_items) {
      const preparation = lineMeta(line, "Preparation").trim();
      const specification = lineSpecification(line).trim();
      const key = [line.name.trim().toLowerCase(), preparation.toLowerCase(), specification.toLowerCase()].join("|");
      const row = rows.get(key) ?? {
        key,
        product: line.name,
        preparation,
        specification,
        quantity: 0,
        estimatedKg: 0,
        weightLines: 0,
        value: 0,
        orders: new Set<string>(),
      };

      row.quantity += Number(line.quantity) || 0;
      row.value += parsePrice(String(line.total));
      row.orders.add(order.number);

      const weight = parseWeightKg(lineMeta(line, "Weight (estimated)"));
      if (weight !== null) {
        row.estimatedKg += weight * (Number(line.quantity) || 0);
        row.weightLines += 1;
      }

      rows.set(key, row);
    }
  }

  return [...rows.values()].sort((a, b) =>
    a.product.localeCompare(b.product, "en-GB", { sensitivity: "base" }) ||
    a.preparation.localeCompare(b.preparation) ||
    a.specification.localeCompare(b.specification)
  );
}

export default async function ChristmasBuyingPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const year = parseYear((await searchParams).year);
  const current = year === currentYear();
  let orders: WooOrder[] = [];
  let loadError: string | null = null;

  try {
    if (current) {
      const [processing, pendingCapture] = await Promise.all([listProcessingOrders(), listPendingCaptureOrders()]);
      orders = [...processing, ...pendingCapture].filter(isChristmas);
    } else {
      orders = (await listCompletedOrdersForYear(year)).filter(isChristmasCompleted);
    }
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load orders from WooCommerce.";
  }

  const rows = buildRows(orders);
  const totalUnits = rows.reduce((sum, row) => sum + row.quantity, 0);
  const totalEstimatedKg = rows.reduce((sum, row) => sum + row.estimatedKg, 0);
  const totalValue = rows.reduce((sum, row) => sum + row.value, 0);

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
              ["Chri\u200bstmas orders", orders.length.toLocaleString("en-GB")],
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
