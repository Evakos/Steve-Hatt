"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WooOrder } from "@/lib/woocommerce/types";
import { PaymentDetails, DeliveryBox, Field, OrderBody, OrderItems, OrderTile, OrderTop, orderMeta, parseWooPrice, toTitleCase, isNotYetDue } from "./order-parts";
import { CustomerNote } from "./customer-note";
import { isImportedOrder } from "@/lib/woocommerce/imported-orders";
import { RefundDialog } from "./refund-dialog";
import { SLIP_LOGO_DATA_URL } from "@/lib/email/slip-logo";

interface Props {
  order: WooOrder;
  canRefund?: boolean;
  confirming?: string;
  completed?: boolean;
}

export default function CompleteOrderCard({ order, canRefund = false, confirming = "", completed = false }: Props) {
  const router = useRouter();
  const slotLabel = orderMeta(order, "_checkout_slot_label") as string | undefined;
  const notDue = isNotYetDue(order);
  const imported = isImportedOrder(order);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refunded, setRefunded] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);

  async function handleComplete() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to mark complete");
        setSubmitting(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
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

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Order #${order.number} - Print Slip</title>
  <style>
    @page { size: A4; margin: 20mm 13mm 10mm 24mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 10.5px; line-height: 1.32; color: #111; margin: 0; padding: 0; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 4px 0 14px; margin: 0 0 18px; border-bottom: 1px solid #e5e7eb; }
    .logo-img { width: 92px; height: auto; }
    .company-details { text-align: right; font-size: 9.5px; line-height: 1.55; color: #475467; }
    .company-details strong { display: block; color: #242E67; font-size: 10px; font-weight: 600; margin-bottom: 3px; }
    .order-info { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; font-size: 10px; padding: 10px 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; }
    .order-info .label { display: block; color: #667085; text-transform: uppercase; letter-spacing: 0.06em; font-size: 8px; font-weight: 600; }
    .order-info .value { font-weight: 600; color: #111; margin-top: 2px; }
    .badges { display: flex; gap: 6px; margin-bottom: 16px; flex-wrap: wrap; }
    .badge { display: inline-block; padding: 3px 9px; font-size: 8.5px; font-weight: 700; text-transform: uppercase; border-radius: 999px; letter-spacing: 0.04em; }
    .badge-delivery { background: #f27052; color: #fff; }
    .badge-collection { background: #2a5f8f; color: #fff; }
    .badge-christmas { background: #1f7a4d; color: #fff; }
    .badge-standard { background: #f0ebe3; color: #6b7280; }
    .section { margin-bottom: 16px; break-inside: avoid; }
    .section-title { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.09em; font-weight: 600; color: #667085; margin-bottom: 7px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .customer-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 14px; font-size: 10px; }
    .customer-field .label { color: #667085; font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; font-size: 8px; margin-bottom: 2px; }
    .customer-field .value { font-weight: 500; color: #111; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 9.5px; margin-top: 3px; }
    .items-table th, .items-table td { padding: 6px 5px; border-bottom: 1px solid #e5e7eb; text-align: left; vertical-align: middle; }
    .items-table tr { break-inside: avoid; }
    .items-table th { font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: #667085; font-size: 8px; background: #fafafa; }
    .items-table .qty { text-align: center; width: 35px; }
    .items-table .price { text-align: right; width: 62px; font-weight: 500; color: #111; }
    .item-name { font-weight: 500; color: #111; }
    .item-detail { font-size: 8.5px; color: #667085; margin-top: 2px; }
    .totals { width: 100%; font-size: 10px; margin-top: 8px; break-inside: avoid; }
    .totals td { padding: 3px 0; }
    .totals .label { color: #667085; }
    .totals .value { text-align: right; font-weight: 500; color: #111; }
    .totals .grand { border-top: 1px solid #242E67; font-weight: 600; font-size: 12px; color: #242E67; padding-top: 7px; }
    .notes { margin-top: 14px; padding-top: 10px; border-top: 1px dashed #cbd0d8; font-size: 9.5px; color: #344054; break-inside: avoid; }
    .notes .label { font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; font-size: 8px; color: #667085; margin-bottom: 6px; display: block; }
    .notes .note-row { display: grid; grid-template-columns: 105px 1fr; gap: 8px; margin-bottom: 3px; font-size: 9px; }
    .notes .note-key { color: #667085; font-weight: 500; }
    .notes .note-value { color: #111; }
    .footer { margin-top: 18px; padding-top: 9px; text-align: center; font-size: 8.5px; color: #8a8f99; border-top: 1px solid #e5e7eb; }
    @media print { .no-print { display: none !important; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    button.no-print { margin-top: 12px; padding: 8px 12px; background: #f27052; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()">Print / Save as PDF</button>
  <div class="header">
    <img class="logo-img" src="${SLIP_LOGO_DATA_URL}" alt="Steve Hatt Fishmongers" />
    <div class="company-details">
      <strong>Steve Hatt Fishmongers</strong>
      88-89 Essex Road, Islington<br />
      London N1 8LU<br />
      020 7226 3963
    </div>
  </div>

  <div class="order-info">
    <div><span class="label">Order #</span> <span class="value">${order.number}</span></div>
    ${String(order.id) !== String(order.number) ? `<div><span class="label">Web ref</span> <span class="value">${order.id}</span></div>` : ""}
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
    ${isDelivery ? `<tr><td class="label">Delivery</td><td class="value">£${parseWooPrice(String(orderMeta(order, "_checkout_delivery_fee") ?? order.shipping_total ?? "0")).toFixed(2)}</td></tr>` : ""}
    <tr class="grand"><td class="label">Total</td><td class="value">£${parseWooPrice(String(order.total)).toFixed(2)}</td></tr>
  </table>

  ${(() => {
    const customerNote = order.customer_note?.trim();
    const closingTime = orderMeta(order, "Closing time");
    if (!customerNote && !closingTime) return "";
    return `
    <div class="notes">
      <span class="label">${customerNote ? "Customer note" : "Note"}</span>
      ${customerNote ? `<div class="note-value">${customerNote}</div>` : ""}
      ${closingTime ? `<div class="note-row"><span class="note-key">Shop closes at</span><span class="note-value">${closingTime}</span></div>` : ""}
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

  return (
    <OrderTile className={refunded ? "opacity-40 transition-opacity duration-300" : ""}>
      <OrderTop order={order} />
      <OrderBody>
        <div className="grid grid-cols-2 gap-3">
          <Field label="When">
            <span className="font-medium">{slotLabel ?? "Not set"}</span>
          </Field>
          <Field label="Paid" className="text-right">
            <span className="text-base font-semibold">£{parseWooPrice(order.total).toFixed(2)}</span>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Placed">
            <span className="font-medium">{new Date(order.date_created).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
          </Field>
          {completed && order.date_completed && (
            <Field label="Completed" className="text-right">
              <span className="font-medium">{new Date(order.date_completed).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
            </Field>
          )}
          <PaymentDetails order={order} />
        </div>
        <DeliveryBox order={order} />
        <CustomerNote order={order} />
        <OrderItems order={order} />
        <div className="mt-auto flex flex-col gap-2 pt-4">
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex flex-col gap-2 @[20rem]:flex-row">
            {completed || imported ? (
              <div
                aria-disabled="true"
                className="flex w-full items-center justify-center whitespace-nowrap bg-teal/15 px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-semibold text-teal @[20rem]:flex-1"
                style={{ borderRadius: "6px" }}
              >
                {order.status === "refunded" ? "Refunded" : "Completed"}
              </div>
            ) : (
            <button
              type="button"
              onClick={handleComplete}
              disabled={submitting || notDue}
              title={notDue ? "Not due until its collection/delivery date" : undefined}
              className="w-full whitespace-nowrap bg-teal px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-teal/90 disabled:cursor-not-allowed disabled:opacity-50 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              {submitting ? "Completing…" : notDue ? "Not due yet" : "Mark Complete"}
            </button>
            )}
            <button
              type="button"
              onClick={openPrintSlip}
              className="w-full whitespace-nowrap bg-navy px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-navy/90 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              Print Slip
            </button>
            {canRefund && !imported && (
<button
              type="button"
              onClick={() => setRefundOpen(true)}
              disabled={refunded}
              className="w-full whitespace-nowrap bg-red-600 px-2.5 py-2 text-[clamp(11px,0.85vw,13px)] font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 @[20rem]:flex-1"
              style={{ borderRadius: "6px" }}
            >
              {refunded ? "Refunded" : "Refund"}
            </button>
)}
          </div>
        </div>
      </OrderBody>
        <RefundDialog
        order={order}
        confirming={confirming}
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        onRefunded={() => {
          setRefunded(true);
          router.refresh();
        }}
      />
    </OrderTile>
  );
}
