"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WooOrder } from "@/lib/woocommerce/types";
import { DeliveryBox, Field, OrderBody, OrderTile, OrderTop, orderMeta, parseWooPrice, toTitleCase } from "./order-parts";
import { CustomerNote } from "./customer-note";
import { SLIP_LOGO_DATA_URL } from "./slip-logo";

// Pay360 authorisations expire 7 days after creation by default - after that, Capture (and
// Cancel) both fail (docs.pay360.com/cards/authorisations). Order date_created is a reliable
// proxy for "when the hold was placed" since the WooCommerce order is only ever created right
// after a successful authoriseSale (see create-order-from-payment.ts).
const AUTH_EXPIRY_DAYS = 7;
const AUTH_WARNING_DAYS = 5;

interface Props {
  order: WooOrder;
}

export default function CaptureOrderCard({ order }: Props) {
  const router = useRouter();
  const authorisedAmount = parseWooPrice(String(orderMeta(order, "_cardstream_authorised_amount") ?? order.total));
  const depositAmount = parseWooPrice(String(orderMeta(order, "_cardstream_deposit_amount") ?? "0"));
  const slotLabel = orderMeta(order, "_checkout_slot_label") as string | undefined;

  const daysSinceAuth = Math.floor((new Date().getTime() - new Date(order.date_created).getTime()) / 86_400_000);
  const authExpired = daysSinceAuth >= AUTH_EXPIRY_DAYS;
  const authExpiringSoon = !authExpired && daysSinceAuth >= AUTH_WARNING_DAYS;

  const [amounts, setAmounts] = useState<Record<number, string>>(
    Object.fromEntries(order.line_items.map((li) => [li.id, li.total]))
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refunded, setRefunded] = useState(false);
  const [refunding, setRefunding] = useState(false);

  const finalTotal = Object.values(amounts).reduce((sum, v) => sum + (parseWooPrice(v) || 0), 0);
  // Deposit orders already collected a lump sum at checkout - only the balance needs capturing now.
  const balanceOwed = Math.max(0, finalTotal - depositAmount);
  const overAuthorised = balanceOwed > authorisedAmount + 0.001; // small epsilon for float rounding
  const depositOverpaid = depositAmount > 0 && finalTotal < depositAmount - 0.001;

  async function handleCapture() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          lineItems: Object.entries(amounts).map(([id, finalTotal]) => ({ id: Number(id), finalTotal: Number(finalTotal) })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Capture failed");
        setSubmitting(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  async function handleRefund() {
    const typed = window.prompt(
      `This refunds £${order.total} for order #${order.number} immediately (real money).\n\nTo confirm, type the order number "${order.number}":`
    );
    if (typed === null) return; // cancelled
    if (typed.trim() !== String(order.number)) {
      setError("Refund cancelled — the order number you typed didn't match.");
      return;
    }
    setRefunding(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRefunded(true);
        router.refresh();
      } else {
        setError(data.error ?? "Refund failed — you may need to refund in WordPress.");
      }
    } catch {
      setError("Network error — try again, or refund in WordPress.");
    } finally {
      setRefunding(false);
    }
  }

  function openPrintSlip() {
    const isDelivery = orderMeta(order, "_checkout_fulfilment_type") === "delivery";
    const isChristmas = orderMeta(order, "_checkout_is_christmas") === "true";
    const customerName = toTitleCase(`${order.billing.first_name} ${order.billing.last_name}`.trim());
    const customerPhone = order.billing.phone;
    const customerEmail = order.billing.email;
    const address = isDelivery
      ? [order.shipping?.address_1, order.shipping?.address_2, order.shipping?.city, order.shipping?.postcode].filter(Boolean).join(", ")
      : "Click & Collect";
    const dateCreated = new Date(order.date_created).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

    // Human-readable labels for meta keys
    const metaLabels: Record<string, string> = {
      "_checkout_order_ref": "Order Reference",
      "_checkout_slot_date": "Slot Date",
      "_checkout_slot_label": "Collection Slot",
      "Closing time": "Closing Time",
    };

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Order #${order.number} - Print Slip</title>
  <style>
    @page { margin: 15mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 12px; line-height: 1.5; color: #111; margin: 0; padding: 0; }
    .header { text-align: center; border-bottom: 3px solid #242E67; padding-bottom: 16px; margin-bottom: 20px; }
    .logo-img { width: 120px; height: auto; margin-bottom: 8px; }
    .logo-text { font-family: Georgia, serif; font-size: 26px; font-weight: 700; color: #242E67; margin-bottom: 2px; }
    .tagline { font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.15em; margin-bottom: 10px; }
    .address { font-size: 11px; color: #444; margin-bottom: 2px; }
    .order-info { display: flex; justify-content: space-between; margin-bottom: 18px; font-size: 11px; padding: 12px 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; }
    .order-info .label { color: #666; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }
    .order-info .value { font-weight: 600; color: #111; }
    .badges { display: flex; gap: 8px; margin-bottom: 18px; flex-wrap: wrap; }
    .badge { display: inline-block; padding: 4px 12px; font-size: 10px; font-weight: 700; text-transform: uppercase; border-radius: 999px; letter-spacing: 0.04em; }
    .badge-delivery { background: #f27052; color: #fff; }
    .badge-collection { background: #2a5f8f; color: #fff; }
    .badge-christmas { background: #1f7a4d; color: #fff; }
    .badge-standard { background: #f0ebe3; color: #6b7280; }
    .section { margin-bottom: 18px; }
    .section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; font-weight: 700; color: #666; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .customer-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 11px; }
    .customer-field .label { color: #666; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; font-size: 10px; margin-bottom: 2px; }
    .customer-field .value { font-weight: 600; color: #111; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 4px; }
    .items-table th, .items-table td { padding: 8px 6px; border-bottom: 1px solid #e5e7eb; text-align: left; }
    .items-table th { font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #666; font-size: 10px; background: #fafafa; }
    .items-table .qty { text-align: center; width: 45px; }
    .items-table .price { text-align: right; width: 80px; font-weight: 600; color: #111; }
    .item-name { font-weight: 600; color: #111; }
    .item-detail { font-size: 10px; color: #666; margin-top: 3px; }
    .totals { width: 100%; font-size: 11px; margin-top: 8px; }
    .totals td { padding: 5px 0; }
    .totals .label { color: #666; }
    .totals .value { text-align: right; font-weight: 600; color: #111; }
    .totals .grand { border-top: 2px solid #242E67; font-weight: 700; font-size: 13px; color: #242E67; padding-top: 10px; }
    .notes { margin-top: 18px; padding-top: 14px; border-top: 1px dashed #ccc; font-size: 11px; color: #444; }
    .notes .label { font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; font-size: 10px; color: #666; margin-bottom: 8px; display: block; }
    .notes .note-row { display: flex; gap: 12px; margin-bottom: 4px; font-size: 10.5px; }
    .notes .note-key { color: #666; font-weight: 600; min-width: 130px; flex-shrink: 0; }
    .notes .note-value { color: #111; }
    .footer { margin-top: 28px; text-align: center; font-size: 10px; color: #999; border-top: 1px solid #e5e7eb; padding-top: 14px; }
    @media print { .no-print { display: none; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    button.no-print { margin-top: 16px; padding: 8px 16px; background: #f27052; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()">Print / Save as PDF</button>
  <div class="header">
    <img class="logo-img" src="${SLIP_LOGO_DATA_URL}" alt="Steve Hatt Fishmongers" />
    <div class="tagline">Est. 1895</div>
    <div class="address">88-89 Essex Road, Islington, London N1 8LU</div>
    <div class="address">Tel: 020 7226 3963</div>
  </div>

  <div class="order-info">
    <div><span class="label">Order #</span> <span class="value">${order.number}</span></div>
    <div><span class="label">Date</span> <span class="value">${dateCreated}</span></div>
    <div><span class="label">Status</span> <span class="value">${order.status}</span></div>
  </div>

  <div class="badges">
    <span class="badge ${isDelivery ? "badge-delivery" : "badge-collection"}">${isDelivery ? "Delivery" : "Collection"}</span>
    <span class="badge ${isChristmas ? "badge-christmas" : "badge-standard"}">${isChristmas ? "Christmas Order" : "Standard Order"}</span>
  </div>

  <div class="section">
    <div class="section-title">Customer</div>
    <div class="customer-grid">
      <div class="customer-field"><div class="label">Name</div><div class="value">${customerName || "—"}</div></div>
      <div class="customer-field"><div class="label">Phone</div><div class="value">${customerPhone || "—"}</div></div>
      <div class="customer-field"><div class="label">Email</div><div class="value">${customerEmail || "—"}</div></div>
      <div class="customer-field"><div class="label">${isDelivery ? "Delivery to" : "Collect from"}</div><div class="value">${address}</div></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">When</div>
    <div style="font-weight: 600;">${slotLabel || "Not set"}</div>
  </div>

  <div class="section">
    <div class="section-title">Items (${order.line_items.length})</div>
    <table class="items-table">
      <thead>
        <tr>
          <th class="qty">Qty</th>
          <th>Item</th>
          <th class="price">Total</th>
        </tr>
      </thead>
      <tbody>
        ${order.line_items.map((li) => {
          const weight = li.meta_data.find((m) => m.key === "Weight (estimated)")?.value as string | undefined;
          const prep = li.meta_data.find((m) => m.key === "Preparation")?.value as string | undefined;
          return `
          <tr>
            <td class="qty">${li.quantity}×</td>
            <td>
              <div class="item-name">${li.name}</div>
              ${prep || weight ? `<div class="item-detail">${[prep, weight ? `${weight}` : ""].filter(Boolean).join(" · ")}</div>` : ""}
            </td>
            <td class="price">£${parseWooPrice(li.total).toFixed(2)}</td>
          </tr>
        `}).join("")}
      </tbody>
    </table>
  </div>

  <table class="totals">
    <tr><td class="label">Subtotal</td><td class="value">£${parseWooPrice(String(orderMeta(order, "_checkout_subtotal") ?? order.line_items.reduce((sum, li) => sum + parseWooPrice(String(li.total)), 0))).toFixed(2)}</td></tr>
    ${isDelivery ? `<tr><td class="label">Delivery</td><td class="value">£${parseWooPrice(String(orderMeta(order, "_checkout_delivery_fee") ?? "0")).toFixed(2)}</td></tr>` : ""}
    <tr class="grand"><td class="label">Total</td><td class="value">£${parseWooPrice(String(order.total)).toFixed(2)}</td></tr>
  </table>

  ${(() => {
    const notes = order.meta_data.filter(m => ["_checkout_order_ref", "Closing time", "_checkout_slot_date", "_checkout_slot_label"].includes(m.key));
    if (notes.length === 0) return "";
    return `
    <div class="notes">
      <span class="label">Notes</span>
      ${notes.map(n => `<div class="note-row"><span class="note-key">${metaLabels[n.key] || n.key}:</span><span class="note-value">${n.value}</span></div>`).join("")}
    </div>
    `;
  })()}

  <div class="footer">
    Steve Hatt Fishmongers · 88-89 Essex Road, Islington, London N1 8LU · 020 7226 3963
  </div>
</body>
</html>
    `;

    // Use iframe to avoid popup blockers. Print once the logo image has loaded so it shows.
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) return;
    doc.open();
    doc.write(html);
    doc.close();
    const img = doc.querySelector("img");
    const doPrint = () => {
      win.focus();
      win.print();
      setTimeout(() => iframe.remove(), 1000);
    };
    if (img && !img.complete) {
      img.addEventListener("load", doPrint, { once: true });
      img.addEventListener("error", doPrint, { once: true });
    } else {
      doPrint();
    }
  }

  const authText =
    (daysSinceAuth <= 0 ? "Today" : `${daysSinceAuth} day${daysSinceAuth === 1 ? "" : "s"} ago`) +
    (authExpired
      ? `. The hold has likely expired (Pay360 holds last ${AUTH_EXPIRY_DAYS} days), so capture may fail.`
      : authExpiringSoon
        ? `. Expires in ${AUTH_EXPIRY_DAYS - daysSinceAuth} day${AUTH_EXPIRY_DAYS - daysSinceAuth === 1 ? "" : "s"}, capture soon.`
        : "");

  return (
    <OrderTile tone={authExpired ? "alert" : "normal"} className={refunded ? "opacity-40 transition-opacity duration-300" : ""}>
      <OrderTop order={order} />
      <OrderBody>
        <div className="grid grid-cols-2 gap-3">
          <Field label="When">
            <span className="font-medium">{slotLabel ?? "Not set"}</span>
          </Field>
          <Field label={depositAmount > 0 ? "Balance held on card" : "Held on card"} className="text-right">
            <span className="text-base font-semibold">£{authorisedAmount.toFixed(2)}</span>
            {depositAmount > 0 && <span className="block text-xs text-text-light">Deposit paid £{depositAmount.toFixed(2)}</span>}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Placed">
            <span className="font-medium">{new Date(order.date_created).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
          </Field>
        </div>
        <DeliveryBox order={order} />
        <CustomerNote order={order} />
        <Field label="Card authorised">
          <span className={authExpired ? "font-medium text-red-600" : authExpiringSoon ? "font-medium text-amber-600" : ""}>
            {authText}
          </span>
        </Field>

        <Field label="Final weighed price, per item">
          <ul className="mt-1 divide-y divide-border border-y border-border">
            {order.line_items.map((li) => {
              const unitPriceApplied = li.meta_data.find((m) => m.key === "Unit price applied")?.value as
                | string
                | undefined;
              const weightEstimated = li.meta_data.find((m) => m.key === "Weight (estimated)")?.value as
                | string
                | undefined;
              return (
                <li key={li.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0">
                    <span className="font-semibold">{li.quantity}×</span> {li.name}
                    {(unitPriceApplied || weightEstimated) && (
                      <span className="block text-xs text-text-light">
                        {[unitPriceApplied && `${unitPriceApplied} applied`, weightEstimated && `${weightEstimated}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="text-text-light">£</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amounts[li.id]}
                      onChange={(e) => setAmounts((prev) => ({ ...prev, [li.id]: e.target.value }))}
                      className="w-20 border border-border px-2 py-1 text-right text-sm"
                      style={{ borderRadius: "4px" }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </Field>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Field label="Final total">
            <span className="text-base font-semibold">£{finalTotal.toFixed(2)}</span>
            {overAuthorised && <span className="block text-xs text-red-600">More than the amount held</span>}
            {!overAuthorised && depositOverpaid && (
              <span className="block text-xs text-amber-600">Deposit overpayment will be refunded</span>
            )}
          </Field>
          <div className="flex flex-col gap-2 @[20rem]:flex-row">
            <button
              type="button"
              onClick={handleCapture}
              disabled={submitting || overAuthorised || finalTotal <= 0 || refunded}
              className="w-full whitespace-nowrap bg-lobster px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-lobster/90 disabled:cursor-not-allowed disabled:opacity-50 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              {submitting ? "Capturing…" : "Capture Payment"}
            </button>
            <button
              type="button"
              onClick={openPrintSlip}
              className="w-full whitespace-nowrap bg-navy px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-navy/90 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              Print Slip
            </button>
            <button
              type="button"
              onClick={handleRefund}
              disabled={refunded || refunding}
              className="w-full whitespace-nowrap bg-red-600 px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              {refunded ? "Refunded" : refunding ? "Refunding…" : "Refund"}
            </button>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      </OrderBody>
    </OrderTile>
  );
}
