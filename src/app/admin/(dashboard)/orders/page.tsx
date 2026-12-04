import { listPendingCaptureOrders, listProcessingOrders, listPendingPreOrders } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";
import CaptureOrderCard from "./capture-order-card";
import CompleteOrderCard from "./complete-order-card";
import { parseSort, sortOrders } from "./order-sort";
import { SortBar } from "./sort-bar";
import { getAdminSession } from "@/lib/staff-auth";
import { ReopenOrder } from "./reopen-order";
import PreOrderStatusCard from "./preorder-status-card";

// Every order is now charged in full at checkout, so there is nothing to hold and capture later.
// The "Awaiting capture" section is switched off; set this to true to bring it back.
const SHOW_AWAITING_CAPTURE = false;

// Orders sit in a grid that packs four tiles per row on a laptop and steps down on narrower screens.
const GRID = "orders-grid mt-4";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string | string[] }>;
}) {
  const sort = parseSort((await searchParams).sort);
  const [pendingCapture, processingRaw, pendingPreOrders] = await Promise.all([
    SHOW_AWAITING_CAPTURE ? listPendingCaptureOrders() : Promise.resolve<WooOrder[]>([]),
    listProcessingOrders(),
    listPendingPreOrders(),
  ]);
  const processing = sortOrders(processingRaw, sort);
  const christmasPreOrders = sortOrders(
    pendingPreOrders.filter((order) => order.meta_data.find((m) => m.key === "_checkout_is_christmas")?.value === "true"),
    sort
  );

  const session = await getAdminSession();
  const canRefund = session?.role === "owner" || session?.role === "super_admin";
  const confirming = session?.name || session?.email || "";

  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-navy">Orders</h1>
      <p className="mt-1 text-sm text-text-light">
        Paid orders ready to prepare. Pending Christmas pre-orders show here only if there are any.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <SortBar current={sort} />
        <ReopenOrder />
      </div>

      <div className="mt-5 space-y-5">
        {/* Only shown when something is actually held, so the capture explanation never appears for nothing. */}
        {pendingCapture.length > 0 && (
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

        <section className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "16px" }}>
          <SectionHeading title="Orders Being Prepared" count={processing.length} />
          <p className="mt-1.5 text-xs leading-relaxed text-text-light">
            Already charged and being prepared. Mark complete once the order has been collected or delivered.
          </p>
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

        {christmasPreOrders.length > 0 && (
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
