import "server-only";
import { wooFetch, wooFetchPage } from "./client";
import type { WooOrder, WooOrderInput } from "./types";

/** Fetch every page of an orders query concurrently instead of one page at a time. Page count comes
 * from the X-WP-TotalPages header, so no speculative pages are requested. Bounded to `concurrency`
 * in-flight requests so a large import does not flatten the WordPress host. */
async function fetchAllOrders(
  searchParams: Record<string, string | number | undefined>,
  revalidate: number | undefined,
  concurrency = 4,
): Promise<WooOrder[]> {
  const first = await wooFetchPage<WooOrder[]>("orders", {
    searchParams: { ...searchParams, per_page: 100, page: 1 },
    next: revalidate === undefined ? undefined : { revalidate },
  });
  const all = [...first.data];
  const pages = Array.from({ length: Math.max(0, Math.min(first.totalPages, 50) - 1) }, (_, index) => index + 2);
  for (let start = 0; start < pages.length; start += concurrency) {
    const batch = await Promise.all(
      pages.slice(start, start + concurrency).map((page) =>
        wooFetchPage<WooOrder[]>("orders", {
          searchParams: { ...searchParams, per_page: 100, page },
          next: revalidate === undefined ? undefined : { revalidate },
        })
      )
    );
    for (const result of batch) all.push(...result.data);
  }
  return all;
}


export async function createWooOrder(input: WooOrderInput): Promise<WooOrder> {
  return wooFetch<WooOrder>("orders", { method: "POST", body: input });
}

/**
 * Best-effort lookup used by the Pay360 webhook to avoid double-creating an order if the
 * client's /api/checkout/confirm round-trip already succeeded. WooCommerce's REST API doesn't
 * offer a guaranteed exact-match filter on the free-text `transaction_id` field, so this is a
 * search, not a precise query - see master plan Phase C3 for the known reconciliation gap.
 */
export async function findOrderByTransactionId(transactionId: string): Promise<WooOrder | undefined> {
  const matches = await wooFetch<WooOrder[]>("orders", {
    searchParams: { search: transactionId, per_page: 1 },
    next: { revalidate: 0 },
  });
  return matches[0];
}

/** Orders authorised but not yet captured - the /admin/orders queue. "on-hold" is only ever
 * used by this app for that meaning (see create-order-from-payment.ts), so status alone is a
 * reliable filter without needing to also check the _cardstream_capture_status meta. */
export async function listPendingCaptureOrders(): Promise<WooOrder[]> {
  return wooFetch<WooOrder[]>("orders", {
    searchParams: { status: "on-hold", per_page: 50, orderby: "date", order: "asc" },
    next: { revalidate: 0 },
  });
}

/** Christmas pre-orders whose card has been verified (see create-preorder-from-verification.ts)
 * but not yet re-authorised close to the delivery date - the cron reauthorisation job's queue
 * (src/app/api/cron/reauthorise-preorders/route.ts), also shown read-only on /admin/orders.
 * "pending" (WooCommerce's own "order received, no payment yet" status) is only ever used by
 * this app for that meaning, so status alone is a reliable filter - same pattern as
 * listPendingCaptureOrders. */
export async function listPendingPreOrders(): Promise<WooOrder[]> {
  const orders = await wooFetch<WooOrder[]>("orders", {
    searchParams: { status: "pending", per_page: 50, orderby: "date", order: "asc" },
    next: { revalidate: 0 },
  });
  // Orders still waiting for the customer to pay on Pay360's card page are "pending" too, but aren't pre-orders.
  return orders.filter((o) => !o.meta_data.some((m) => m.key === "_checkout_awaiting_payment" && m.value === "yes"));
}

/** First year with any orders on record (the old website's history starts in 2020). */
export const FIRST_ORDER_YEAR = 2020;

/** Every order placed in a calendar year, for the reporting and history views. Defaults to paid-ish orders,
 * which is what the sales figures should count; pass a status list to include others. */
export async function listOrdersForYear(year: number, statuses = "processing,completed,on-hold"): Promise<WooOrder[]> {
  return fetchAllOrders(
    {
      status: statuses,
      after: `${year}-01-01T00:00:00`,
      before: `${year + 1}-01-01T00:00:00`,
      orderby: "date",
      order: "desc",
    },
    300
  );
}

export interface MonthlySeries {
  months: { month: string; label: string; revenue: number; orders: number; year: number }[];
  /** Christmas orders (flagged as Christmas, or imported from the old Christmas shop), per year. */
  christmas: { year: number; orders: number; revenue: number }[];
}

/** Monthly revenue for every month from the first year onwards, oldest first, plus per-year Christmas
 * totals derived in the same pass. Fetches id/date/total and meta only, cached for an hour. */
export async function monthlyRevenueSinceFirstYear(): Promise<MonthlySeries> {
  const start = new Date(Date.UTC(FIRST_ORDER_YEAR, 0, 1));
  const now = new Date();
  const months: { month: string; label: string; revenue: number; orders: number; year: number }[] = [];
  const christmasByYear = new Map<number, { orders: number; revenue: number }>();
  for (let d = new Date(start); d <= now; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    months.push({ month: key, label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), revenue: 0, orders: 0, year: d.getUTCFullYear() });
  }
  if (months.length === 0) return { months, christmas: [] };
  const byKey = new Map(months.map((m) => [m.month, m]));
  for (let year = FIRST_ORDER_YEAR; year <= now.getFullYear(); year++) {
    const orders = await fetchAllOrders(
      {
        status: "processing,completed,on-hold",
        after: `${year}-01-01T00:00:00`,
        before: `${year + 1}-01-01T00:00:00`,
        orderby: "date",
        order: "asc",
        _fields: "id,status,date_created,total,meta_data",
      },
      3600
    );
    for (const o of orders) {
      const key = String(o.date_created).slice(0, 7);
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.revenue += toAmount(o.total);
        bucket.orders += 1;
      }
      const meta = (o.meta_data ?? []) as { key: string; value: unknown }[];
      const isXmas =
        meta.some((m) => m.key === "_checkout_is_christmas" && String(m.value) === "true") ||
        meta.some((m) => m.key === "_imported_from" && String(m.value).includes("christmas.stevehattfishmongers.co.uk"));
      if (isXmas) {
        const year = Number(key.slice(0, 4));
        const agg = christmasByYear.get(year) ?? { orders: 0, revenue: 0 };
        agg.orders += 1;
        agg.revenue += toAmount(o.total);
        christmasByYear.set(year, agg);
      }
    }
  }
  const christmas = [...christmasByYear.entries()]
    .map(([year, v]) => ({ year, orders: v.orders, revenue: v.revenue }))
    .sort((a, b) => a.year - b.year);
  return { months, christmas };
}

/** Every completed or refunded order placed in one calendar year, for the year tabs on the Completed view.
 * Includes the old website's orders (2020 to 2026) and the old Christmas shop's (2023 to 2025), imported as history. */
export async function listCompletedOrdersForYear(year: number): Promise<WooOrder[]> {
  return fetchAllOrders(
    {
      status: "completed,refunded",
      after: `${year}-01-01T00:00:00`,
      before: `${year + 1}-01-01T00:00:00`,
      orderby: "date",
      order: "desc",
    },
    0
  );
}

/** Cheap count of orders waiting to be prepared, optionally only those placed after `since` (epoch ms).
 * Reads only the X-WP-Total header with per_page=1. Cached for 30 seconds so admin navigations
 * don't hammer WooCommerce, but the badge still reflects reality within half a minute. */
export async function countOpenOrders(since?: number | null): Promise<number> {
  const sinceMs = since ?? Date.now() - 24 * 60 * 60 * 1000;
  try {
    const { total } = await wooFetchPage<WooOrder[]>("orders", {
      searchParams: {
        status: "processing",
        per_page: 1,
        after: new Date(sinceMs).toISOString(),
      },
      next: { revalidate: 30 },
    });
    return total;
  } catch {
    return 0;
  }
}

/** Orders captured/charged but not yet marked complete - the second /admin/orders queue.
 * "processing" is only ever used by this app for that meaning (see
 * src/app/api/admin/capture/route.ts), so status alone is a reliable filter. */
export async function listProcessingOrders(): Promise<WooOrder[]> {
  return listAllOrdersByStatus("processing");
}

/** Pages through every order with the given status (WooCommerce caps each page at 100), oldest first,
 * so the admin never silently drops orders beyond the first page. */
async function listAllOrdersByStatus(status: string): Promise<WooOrder[]> {
  return fetchAllOrders({ status, orderby: "date", order: "asc" }, 0);
}

export async function getWooOrder(id: number): Promise<WooOrder> {
  return wooFetch<WooOrder>(`orders/${id}`, { next: { revalidate: 0 } });
}

export async function updateWooOrder(id: number, input: WooOrderInput): Promise<WooOrder> {
  return wooFetch<WooOrder>(`orders/${id}`, { method: "PUT", body: input });
}

/** Creates a refund on the order via WooCommerce (which processes it through the payment gateway,
 * exactly like the WP admin refund screen). `apiRefund: true` asks WooCommerce to refund the card
 * through the gateway; the amount is the amount to refund. */
export async function createWooRefund(
  orderId: number,
  input: { amount: string; reason?: string; apiRefund?: boolean }
): Promise<{ id: number; amount: string; reason?: string }> {
  return wooFetch(`orders/${orderId}/refunds`, {
    method: "POST",
    body: { amount: input.amount, reason: input.reason ?? "", api_refund: input.apiRefund ?? true },
  });
}

/** Order history shown on /account - only orders placed while signed in (guest checkout orders
 * have no customer_id, so they never show up here). */
export async function listCustomerOrders(customerId: number): Promise<WooOrder[]> {
  return wooFetch<WooOrder[]>("orders", {
    searchParams: { customer: customerId, per_page: 50, orderby: "date", order: "desc" },
    next: { revalidate: 0 },
  });
}

export interface OrderYearTotal {
  /** Placed orders in that calendar year, counting refunded orders too. */
  orders: number;
  /** Gross value of those orders, before refunds. */
  gross: number;
}

const toAmount = (value: string) => {
  const n = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** Totals per calendar year for paid orders (processing, completed, on-hold). Refunded orders
 * are left out of the revenue figures. Fetches order headers only (no line items), paged at 100,
 * so a full decade of history fits in a few calls. */
export async function orderTotalsByYear(firstYear: number): Promise<Map<number, OrderYearTotal>> {
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => firstYear + i);
  // Fetched one year at a time on purpose: fanning out every year at once hammers a small
  // WordPress host. Results are cached for an hour, so this only hurts once per hour.
  const totals = new Map<number, OrderYearTotal>();
  for (const year of years) {
    const orders = await fetchAllOrders(
      {
        status: "processing,completed,on-hold",
        after: `${year}-01-01T00:00:00`,
        before: `${year + 1}-01-01T00:00:00`,
        orderby: "date",
        order: "desc",
        _fields: "id,status,total",
      },
      3600
    );
    totals.set(year, { orders: orders.length, gross: orders.reduce((sum, o) => sum + toAmount(o.total), 0) });
  }
  return totals;
}
