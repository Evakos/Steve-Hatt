import Link from "next/link";
import { listPendingCaptureOrders, listProcessingOrders, listPendingPreOrders, listCompletedOrdersForYear } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";
import CaptureOrderCard from "./capture-order-card";
import CompleteOrderCard from "./complete-order-card";
import { parseSort, sortOrders } from "./order-sort";
import { SortBar } from "./sort-bar";
import { getAdminSession } from "@/lib/staff-auth";
import { ReopenOrder } from "./reopen-order";
import PreOrderStatusCard from "./preorder-status-card";
import MarkOrdersSeen from "./mark-orders-seen";

// Every order is now charged in full at checkout, so there is nothing to hold and capture later.
// The "Awaiting capture" section is switched off; set this to true to bring it back.
const SHOW_AWAITING_CAPTURE = false;

// Orders sit in a grid that packs four tiles per row on a laptop and steps down on narrower screens.
const GRID = "orders-grid mt-4";
const PAGE_SIZE = 24;
// The first year with orders on record (the old website's history starts in 2020).
const FIRST_ORDER_YEAR = 2020;
const currentYear = () => new Date().getFullYear();
const orderYears = () => Array.from({ length: currentYear() - FIRST_ORDER_YEAR + 1 }, (_, i) => currentYear() - i);

function parseYear(raw: string | string[] | undefined): number {
  const value = Number.parseInt((Array.isArray(raw) ? raw[0] : raw) ?? "", 10);
  return value >= FIRST_ORDER_YEAR && value <= currentYear() ? value : currentYear();
}

function parsePage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function pageHref(page: number, tab: "active" | "completed", sort: ReturnType<typeof parseSort>, year?: number): string {
  const params = new URLSearchParams();
  if (tab === "completed") params.set("tab", "completed");
  if (tab === "completed" && year && year !== currentYear()) params.set("year", String(year));
  if (sort !== "newest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/orders?${query}` : "/admin/orders";
}

function paginate<T>(items: T[], requestedPage: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * PAGE_SIZE;
  return { page, totalPages, items: items.slice(start, start + PAGE_SIZE) };
}

function Pagination({ page, totalPages, tab, sort, year }: { page: number; totalPages: number; tab: "active" | "completed"; sort: ReturnType<typeof parseSort>; year?: number }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="mt-4 mb-1 flex flex-wrap items-center justify-between gap-3" aria-label="Order pages">
      <p className="text-xs font-medium text-text-light">Page {page} of {totalPages}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {page > 1 && <Link href={pageHref(page - 1, tab, sort, year)} className="rounded-md border border-border px-2.5 py-1.5 text-sm font-medium text-navy hover:bg-cream">Previous</Link>}
        {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
          <Link
            key={number}
            href={pageHref(number, tab, sort, year)}
            aria-current={number === page ? "page" : undefined}
            className={`h-8 min-w-8 rounded-md border px-2 text-center text-sm font-medium leading-8 ${number === page ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
          >
            {number}
          </Link>
        ))}
        {page < totalPages && <Link href={pageHref(page + 1, tab, sort, year)} className="rounded-md border border-border px-2.5 py-1.5 text-sm font-medium text-navy hover:bg-cream">Next</Link>}
      </div>
    </nav>
  );
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string | string[]; tab?: string | string[]; page?: string | string[]; year?: string | string[] }>;
}) {
  const params = await searchParams;
  const sort = parseSort(params.sort);
  const tab = (Array.isArray(params.tab) ? params.tab[0] : params.tab) === "completed" ? "completed" : "active";
  const requestedPage = parsePage(params.page);
  const completedView = tab === "completed";
  const year = parseYear(params.year);
  const [pendingCapture, processingRaw, pendingPreOrders, completedRaw] = await Promise.all([
    !completedView && SHOW_AWAITING_CAPTURE ? listPendingCaptureOrders() : Promise.resolve<WooOrder[]>([]),
    completedView ? Promise.resolve<WooOrder[]>([]) : listProcessingOrders(),
    completedView ? Promise.resolve<WooOrder[]>([]) : listPendingPreOrders(),
    completedView ? listCompletedOrdersForYear(year) : Promise.resolve<WooOrder[]>([]),
  ]);
  const processingAll = sortOrders(processingRaw, sort);
  const completedAll = sortOrders(completedRaw, sort);
  const processingPage = paginate(processingAll, requestedPage);
  const completedPage = paginate(completedAll, requestedPage);
  const processing = processingPage.items;
  const completed = completedPage.items;
  const christmasPreOrders = sortOrders(
    pendingPreOrders.filter((order) => order.meta_data.find((m) => m.key === "_checkout_is_christmas")?.value === "true"),
    sort
  );

  const session = await getAdminSession();
  const canRefund = session?.role === "owner" || session?.role === "super_admin";
  const confirming = session?.name || session?.email || "";

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <MarkOrdersSeen />
      <h1 className="font-serif text-2xl font-bold text-navy">Orders</h1>
      <p className="mt-1 text-sm text-text-light">
        Paid orders ready to prepare. Pending Christmas pre-orders show here only if there are any.
      </p>
      <div className="mt-5 rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <SortBar current={sort} tab={tab} />
          </div>
          <div className="border-t border-border pt-3 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-light">Reopen an order</p>
            <ReopenOrder />
          </div>
        </div>
      </div>
      <nav className="mt-4 flex flex-wrap items-center gap-3" aria-label="Order views">
        <div className="inline-flex rounded-lg border border-border bg-cream p-1">
          <Link
            href={`/admin/orders${sort === "newest" ? "" : `?sort=${sort}`}`}
            aria-current={!completedView ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${!completedView ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
          >
            Open orders
          </Link>
          <Link
            href={`/admin/orders?tab=completed${sort === "newest" ? "" : `&sort=${sort}`}`}
            aria-current={completedView ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${completedView ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
          >
            Completed
          </Link>
        </div>
        <p className="text-xs text-text-light">
          Older orders are on the <strong>Completed</strong> tab, one tab per year.
        </p>
      </nav>

      <div className="mt-5 space-y-5">
        {/* Only shown when something is actually held, so the capture explanation never appears for nothing. */}
        {!completedView && pendingCapture.length > 0 && (
          <section className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "16px" }}>
            <SectionHeading title="Awaiting Capture" count={pendingCapture.length} />
            <p className="mt-1.5 text-xs leading-relaxed text-text-light">
              The card is held but not charged. Enter the final weighed price per item, then capture to take payment for
              the confirmed amount. Holds expire 7 days after authorisation, so capture the oldest orders (shown first)
              first.
            </p>
            <div className="orders-grid mt-4">
              {pendingCapture.map((order) => (
                <CaptureOrderCard key={order.id} order={order} canRefund={canRefund} confirming={confirming} />
              ))}
            </div>
          </section>
        )}

        {!completedView && (
          <section className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "16px" }}>
            <SectionHeading title="Orders Being Prepared" count={processing.length} />
            <p className="mt-1.5 text-xs leading-relaxed text-text-light">
              Already charged and being prepared. Mark complete once the order has been collected or delivered.
            </p>
            <Pagination page={processingPage.page} totalPages={processingPage.totalPages} tab="active" sort={sort} />
            {processing.length === 0 ? (
              <p className="mt-4 text-sm text-text-light">No orders being prepared right now.</p>
            ) : (
              <div className={GRID}>
                {processing.map((order) => (
                  <CompleteOrderCard key={order.id} order={order} canRefund={canRefund} confirming={confirming} />
                ))}
              </div>
            )}
          </section>
        )}
        {completedView && (
          <section className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "16px" }}>
            <SectionHeading title={`Completed Orders, ${year}`} count={completedAll.length} />
            <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Order years">
              {orderYears().map((y) => (
                <Link
                  key={y}
                  href={pageHref(1, "completed", sort, y)}
                  aria-current={y === year ? "page" : undefined}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium ${y === year ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
                >
                  {y}
                </Link>
              ))}
            </nav>
            <p className="mt-3 text-xs leading-relaxed text-text-light">
              Completed and refunded orders placed in {year}. Orders from the old website and Christmas shop are kept as history only, with a note saying so.
            </p>
            <Pagination page={completedPage.page} totalPages={completedPage.totalPages} tab="completed" sort={sort} year={year} />
            {completed.length === 0 ? (
              <p className="mt-4 text-sm text-text-light">No completed orders in {year}.</p>
            ) : (
              <div className={GRID}>
                {completed.map((order) => (
                  <CompleteOrderCard key={order.id} order={order} canRefund={canRefund} confirming={confirming} completed />
                ))}
              </div>
            )}
          </section>
        )}

        {!completedView && christmasPreOrders.length > 0 && (
          <section className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "16px" }}>
            <SectionHeading title="Christmas Pre-Orders" count={christmasPreOrders.length} />
            <p className="mt-1.5 text-xs leading-relaxed text-text-light">
              Card verified but no hold placed yet. A scheduled job authorises these automatically a few days before
              delivery, then they move to the queue above like any other order. Nothing for you to do here unless one is
              flagged as failed.
            </p>
            <div className={GRID}>
              {christmasPreOrders.map((order) => (
                <PreOrderStatusCard key={order.id} order={order} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function SectionHeading({ title, count }: { title: string; count: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-medium text-navy">{title}</h2>
      <span className="bg-cream px-2.5 py-0.5 text-xs font-medium text-navy" style={{ borderRadius: "999px" }}>
        {count}
      </span>
    </div>
  );
}
