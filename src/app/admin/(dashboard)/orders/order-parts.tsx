import { CheckCircle2, MapPin, Snowflake, Store, Truck } from "lucide-react";
import type { ReactNode } from "react";
import type { WooOrder } from "@/lib/woocommerce/types";
import { importedOrderLabel, isImportedOrder } from "@/lib/woocommerce/imported-orders";

/** Safely parse WooCommerce price strings (handles "$70.40", "70.40", "£70.40", etc.) */
export function parseWooPrice(value: string): number {
  return Number(value.replace(/[^0-9.-]/g, ""));
}

/** Convert a name to title case (e.g., "john smith" → "John Smith") */
export function toTitleCase(name: string): string {
  return name
    .toLowerCase()
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Shared building blocks for the order tiles on /admin/orders, so every tile labels the same
 * things the same way: a coloured Delivery/Collection bar on top, then small capitalised labels
 * (When, Deliver to, Items...) above each value. */

export function orderMeta(order: WooOrder, key: string) {
  return order.meta_data.find((m) => m.key === key)?.value;
}

/** Whether the order was placed while the "Test orders" switch was on. Uses the dedicated
 * `_test_order` meta (not the customer note), so it survives the note being cleared. */
export function isTestOrder(order: WooOrder): boolean {
  const flag = orderMeta(order, "_test_order");
  if (String(flag ?? "").toLowerCase() === "yes") return true;
  const marker = orderMeta(order, "TEST ORDER");
  return typeof marker === "string" && marker.trim() !== "";
}

/** Whether the order's due date is still in the future - it must not be marked complete yet. */
export function isNotYetDue(order: WooOrder): boolean {
  const iso = orderMeta(order, "_checkout_slot_date");
  if (typeof iso !== "string") return false;
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return false;
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(due);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return key > today;
}

/** Outer shell for a tile. The coloured bar is clipped to the rounded corners. */
export function OrderTile({ children, tone = "normal", className = "" }: { children: ReactNode; tone?: "normal" | "alert"; className?: string }) {
  return (
    <div
      className={`flex h-full min-h-[360px] flex-col overflow-hidden border bg-white shadow-sm ${tone === "alert" ? "border-red-300" : "border-border"} ${className}`}
      style={{ borderRadius: "10px" }}
    >
      {children}
    </div>
  );
}

/** Coloured bar (Delivery or Collection, plus Christmas or Standard) with the order number and
 * customer name underneath. */
export function OrderTop({ order }: { order: WooOrder }) {
  const isDelivery = orderMeta(order, "_checkout_fulfilment_type") === "delivery";
  const isChristmas = orderMeta(order, "_checkout_is_christmas") === "true";
  const name = toTitleCase(`${order.billing.first_name} ${order.billing.last_name}`.trim());

  return (
    <>
      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 text-white ${isChristmas ? "bg-[#1f7a4d]" : isDelivery ? "bg-lobster" : "bg-[#2a5f8f]"}`}
      >
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider">
          {isDelivery ? <Truck className="h-3 w-3" /> : <Store className="h-3 w-3" />}
          {isDelivery ? "Delivery" : "Collection"}
        </span>
        <span
          className="inline-flex items-center gap-1 bg-white/20 px-2 py-0.5 text-[10px] font-semibold text-white"
          style={{ borderRadius: "999px" }}
        >
          {isChristmas && <Snowflake className="h-3 w-3" />}
          {isChristmas ? "Christmas order" : "Standard order"}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 px-3 pt-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-text-light">Order #{order.number}</p>
          {String(order.id) !== String(order.number) && !importedOrderLabel(order) && (
            <p className="text-[10px] text-text-light">Web ref {order.id}</p>
          )}
          <p className="text-sm font-semibold leading-tight text-navy">{name || "No name"}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {importedOrderLabel(order) && (
            <span
              className="whitespace-nowrap bg-navy/10 px-2 py-0.5 text-[10px] font-semibold text-navy"
              style={{ borderRadius: "999px" }}
            >
              {importedOrderLabel(order)}
            </span>
          )}
          <PaymentBadge order={order} />
          {isTestOrder(order) && (
            <span
              className="whitespace-nowrap bg-red-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
              style={{ borderRadius: "999px" }}
            >
              Test order
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/** Payment state derived from the Cardstream/Pay360 meta written by checkout and capture. */
export function paymentSummary(order: WooOrder): { label: string; className: string } {
  const capture = orderMeta(order, "_cardstream_capture_status") as string | undefined;
  const preauth = orderMeta(order, "_cardstream_preauth_status") as string | undefined;
  const awaiting = orderMeta(order, "_checkout_awaiting_payment") === "yes" || capture === "awaiting_payment";
  const amount = (key: string) => parseWooPrice(String(orderMeta(order, key) ?? "0"));
  const refunded = amount("_cardstream_refunded_amount") + amount("_cardstream_refund_pending_amount");
  const deposited = amount("_cardstream_deposit_amount");
  const authorised = amount("_cardstream_authorised_amount");

  if (refunded > 0.001) return { label: "Refunded", className: "bg-navy/70 text-white" };
  if (capture === "captured") return { label: "Paid", className: "bg-teal text-white" };
  if (awaiting) return { label: "Awaiting payment", className: "bg-navy text-white" };
  if (capture === "pending" || authorised > 0) {
    return deposited > 0
      ? { label: "Deposit paid", className: "bg-lobster text-white" }
      : { label: "Authorised", className: "bg-lobster text-white" };
  }
  if (preauth === "awaiting_scheduled_auth") return { label: "Awaiting auth", className: "bg-lobster text-white" };
  if (preauth === "auth_failed") return { label: "Payment failed", className: "bg-red-600 text-white" };
  return { label: "Unpaid", className: "bg-red-600 text-white" };
}

/** Small pill showing the order's payment state at a glance. */
export function PaymentBadge({ order }: { order: WooOrder }) {
  const { label, className } = paymentSummary(order);
  return (
    <span
      className={`shrink-0 whitespace-nowrap px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${className}`}
      style={{ borderRadius: "999px" }}
    >
      {label}
    </span>
  );
}

/** Shared readout for the Cardstream/Pay360 payment details staff need for settlement/reconciliation. */
export function PaymentDetails({ order }: { order: WooOrder }) {
  if (isImportedOrder(order)) {
    return (
      <Field label="Payment">
        <span className="font-medium">Imported</span>
        <span className="block text-[11px] text-text-light">No payment record</span>
      </Field>
    );
  }
  const rawId = order.transaction_id || orderMeta(order, "_cardstream_transaction_id") || orderMeta(order, "_pay360_transaction_id");
  const id = typeof rawId === "string" ? rawId.trim() : "";
  const capture = String(orderMeta(order, "_cardstream_capture_status") ?? "");
  const paidAt = order.date_paid ? new Date(order.date_paid) : null;
  const paidAtLabel = paidAt && !Number.isNaN(paidAt.getTime())
    ? paidAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
    : null;
  const depositId = orderMeta(order, "_cardstream_deposit_transaction_id");
  const method = depositId ? "Cardstream deposit" : "Cardstream";
  const paid = Boolean(paidAtLabel) || capture === "captured";

  return (
    <Field label="Payment">
      <span className="font-medium">{method}</span>
      {id ? <span className="mt-0.5 block select-all break-all font-mono text-[11px] text-text-light">{id}</span> : <span className="block text-[11px] text-text-light">No transaction recorded</span>}
      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-text-light">
        {paid && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal" aria-hidden="true" />}
        {paidAtLabel ? `Paid ${paidAtLabel}` : capture === "captured" ? "Paid date not recorded" : "Not paid yet"}
      </span>
    </Field>
  );
}

/** Padded body area under OrderTop. Marked as a container so children can respond to the tile's own width (the grid packs up to four per row, so card width varies independently of the viewport). */
export function OrderBody({ children }: { children: ReactNode }) {
  return <div className="@container flex flex-1 flex-col gap-2 px-3 pb-3 pt-2.5">{children}</div>;
}

/** A small capitalised label above a value. */
export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-text-light">{label}</p>
      <div className="mt-0.5 text-sm text-navy">{children}</div>
    </div>
  );
}

/** Contact details for the order: phone and email on every order (so collections can be called
 * too), plus the delivery address - with a Google Maps link - on delivery orders. */
export function DeliveryBox({ order }: { order: WooOrder }) {
  const isDelivery = orderMeta(order, "_checkout_fulfilment_type") === "delivery";
  const a = order.shipping && order.shipping.address_1 ? order.shipping : order.billing;
  const lines = isDelivery
    ? [a.address_1, a.address_2, a.city, a.postcode].filter((v): v is string => Boolean(v && v.trim()))
    : [];
  const fullAddress = lines.join(", ");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
  const phone = order.billing.phone;
  const email = order.billing.email;

  if (!isDelivery && !phone && !email) return null;

  return (
    <div
      className={`grid min-h-[110px] gap-x-3 gap-y-1.5 px-2.5 py-2 @[17rem]:grid-cols-2 ${isDelivery ? "bg-lobster-light" : "bg-ocean-light"}`}
      style={{ borderRadius: "8px" }}
    >
      {isDelivery && (
        <Field label="Deliver to" className="@[17rem]:row-span-2">
          {lines.length > 0 ? (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-1 font-medium text-navy hover:text-lobster hover:underline underline-offset-2"
              style={{ fontSize: "12px" }}
            >
              <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0" />
              <span className="min-w-0 break-words">
                {lines.map((line, i) => (
                  <span key={i} className="block">
                    {line}
                  </span>
                ))}
              </span>
            </a>
          ) : (
            <span className="font-medium text-red-600">No address recorded, check with the customer</span>
          )}
        </Field>
      )}
      {phone && (
        <Field label="Phone">
          <a href={`tel:${phone.replace(/\s+/g, "")}`} className="font-medium hover:underline">
            {phone}
          </a>
        </Field>
      )}
      {email && (
        <Field label="Email">
          <a href={`mailto:${email}`} className="block break-all font-medium hover:underline" style={{ fontSize: "12px" }}>
            {email}
          </a>
        </Field>
      )}
    </div>
  );
}

/** What was ordered: quantity, name, preparation and the estimated weight where there is one. */
export function OrderItems({ order }: { order: WooOrder }) {
  if (order.line_items.length === 0) return null;
  return (
    <Field label={`Items (${order.line_items.length})`}>
      <ul className="mt-1 divide-y divide-border border-y border-border">
        {order.line_items.map((li) => {
          const weight = li.meta_data.find((m) => m.key === "Weight (estimated)")?.value as string | undefined;
          const prep = li.meta_data.find((m) => m.key === "Preparation")?.value as string | undefined;
          const detail = [prep, weight].filter(Boolean).join(" · ");
          return (
            <li key={li.id} className="flex items-baseline gap-2 py-1">
              <span className="w-7 shrink-0 font-semibold text-[11px]">{li.quantity}×</span>
              <span className="min-w-0 text-sm">
                {li.name}
                {detail && <span className="block text-xs text-text-light">{detail}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Field>
  );
}
