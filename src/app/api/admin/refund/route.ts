import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated, getAdminSession } from "@/lib/staff-auth";
import { getWooOrder, createWooRefund, updateWooOrder } from "@/lib/woocommerce/orders";
import { isImportedOrder, IMPORTED_ORDER_ERROR } from "@/lib/woocommerce/imported-orders";
import { getCardstreamClient } from "@/lib/cardstream/client";
import { sendAdminRefundNotification, sendRefundEmail } from "@/lib/email/send-order-confirmation";

const schema = z.object({
  orderId: z.number().int().positive(),
  /** Amount to refund. Omit to refund the full captured amount. Supports partial refunds. */
  amount: z.number().positive().optional(),
});

/**
 * Refunds an order through Pay360's Refund endpoint, then records the refund in WooCommerce.
 * WooCommerce cannot process the refund itself because this shop does not use a Woo payment
 * gateway plugin - Woo only stores the order and Pay360 transaction ID. Staff-only.
 */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const session = await getAdminSession();
  if (!session || session.role === "staff") {
    return NextResponse.json({ error: "Only an owner can issue refunds." }, { status: 403 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const order = await getWooOrder(parsed.data.orderId);
  if (isImportedOrder(order)) {
    return NextResponse.json({ error: IMPORTED_ORDER_ERROR }, { status: 403 });
  }
  if (["refunded", "cancelled", "failed", "trash"].includes(order.status)) {
    return NextResponse.json({ error: `Order is ${order.status}, so it can't be refunded.` }, { status: 409 });
  }

  const meta = Object.fromEntries(order.meta_data.map((m) => [m.key, m.value]));
  const raw = meta["_cardstream_captured_amount"] || meta["_cardstream_authorised_amount"] || order.total;
  const captured = Number(String(raw).replace(/[^0-9.]/g, ""));
  const alreadyRefunded = Number(String(meta["_cardstream_refunded_amount"] ?? "0").replace(/[^0-9.]/g, "")) || 0;
  const max = captured - alreadyRefunded;
  if (!Number.isFinite(captured) || captured <= 0) {
    return NextResponse.json({ error: "No refundable amount found for this order." }, { status: 400 });
  }
  if (max <= 0) {
    return NextResponse.json({ error: "This order has already been fully refunded." }, { status: 409 });
  }

  const requested = parsed.data.amount ?? max;
  if (!Number.isFinite(requested) || requested <= 0) {
    return NextResponse.json({ error: "Enter a refund amount greater than zero." }, { status: 400 });
  }
  if (requested > max + 0.005) {
    return NextResponse.json({ error: `Refund can't exceed £${max.toFixed(2)} for this order.` }, { status: 400 });
  }
  const amount = requested.toFixed(2);

  const transactionId = String(order.transaction_id || meta["_cardstream_transaction_id"] || meta["_pay360_transaction_id"] || "").trim();
  if (!transactionId) {
    return NextResponse.json({ error: "No Pay360 transaction ID found for this order." }, { status: 400 });
  }

  // The site doesn't use a WooCommerce payment gateway plugin for Pay360, so Woo cannot send the
  // refund itself. Refund directly with Pay360 first, then record the result in Woo without asking
  // Woo to send another refund through a gateway.
  const refundResult = await getCardstreamClient().refundSale({
    transactionId,
    amount: Number(amount),
    orderRef: String(meta["_checkout_order_ref"] ?? order.number),
  });
  if (refundResult.status !== "refunded") {
    return NextResponse.json({ error: `Pay360 refused the refund: ${refundResult.reason}` }, { status: 502 });
  }

  const refundMeta: { key: string; value: string }[] = [
    { key: "_cardstream_refunded_amount", value: (alreadyRefunded + Number(amount)).toFixed(2) },
    { key: "_cardstream_last_refund_transaction_id", value: refundResult.transactionId },
    { key: "_refund_confirmed_by", value: session.email },
    { key: "_refund_confirmed_at", value: new Date().toISOString() },
  ];
  try {
    await updateWooOrder(order.id, { meta_data: refundMeta });
  } catch (err) {
    console.error("Refund succeeded but failed to write refund audit metadata to WooCommerce", err);
  }

  let wooRefundRecorded = true;
  let wooRefundId: number | undefined;
  try {
    const recorded = await createWooRefund(order.id, { amount, reason: "Refund from admin orders", apiRefund: false });
    wooRefundId = recorded.id;
  } catch (err) {
    wooRefundRecorded = false;
    console.error("Pay360 refund succeeded but recording the refund in WooCommerce failed", err);
  }

  try {
    // Confirm to the customer by email (best-effort; a mail failure mustn't fail the refund).
    try {
      await sendRefundEmail({
        to: order.billing.email,
        customerName: order.billing.first_name,
        orderNumber: order.number,
        amount: Number(amount),
      });
    } catch (err) {
      console.error("Refund email failed", err);
    }
    try {
      await sendAdminRefundNotification({
        orderNumber: order.number,
        customerName: [order.billing.first_name, order.billing.last_name].filter(Boolean).join(" ").trim() || "Customer",
        customerEmail: order.billing.email,
        amount: Number(amount),
        refundedBy: session.email,
      });
    } catch (err) {
      console.error("Admin refund notification failed", err);
    }
    return NextResponse.json({
      status: "refunded",
      orderId: order.id,
      number: order.number,
      refundId: wooRefundId,
      refundTransactionId: refundResult.transactionId,
      amount: Number(amount),
      wooRefundRecorded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "The refund failed. You may need to refund in WordPress." },
      { status: 502 }
    );
  }
}
