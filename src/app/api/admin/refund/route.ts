import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated, getAdminSession } from "@/lib/staff-auth";
import { getWooOrder, createWooRefund, updateWooOrder } from "@/lib/woocommerce/orders";
import { isImportedOrder, IMPORTED_ORDER_ERROR } from "@/lib/woocommerce/imported-orders";
import { sendRefundEmail } from "@/lib/email/send-order-confirmation";

const schema = z.object({
  orderId: z.number().int().positive(),
  /** Amount to refund. Omit to refund the full captured amount. Supports partial refunds. */
  amount: z.number().positive().optional(),
});

/**
 * Refunds an order by creating a WooCommerce refund (which processes it through the payment
 * gateway, exactly like the WP admin refund screen - so we don't need to talk to Pay360 directly).
 * Refunds the requested amount (partial) or the full captured/authorised amount. Staff-only.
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
    return NextResponse.json({ error: `Order is ${order.status} — it can't be refunded.` }, { status: 409 });
  }

  const meta = Object.fromEntries(order.meta_data.map((m) => [m.key, m.value]));
  const raw = meta["_cardstream_captured_amount"] || meta["_cardstream_authorised_amount"] || order.total;
  const max = Number(String(raw).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(max) || max <= 0) {
    return NextResponse.json({ error: "No refundable amount found for this order." }, { status: 400 });
  }

  const requested = parsed.data.amount ?? max;
  if (!Number.isFinite(requested) || requested <= 0) {
    return NextResponse.json({ error: "Enter a refund amount greater than zero." }, { status: 400 });
  }
  if (requested > max + 0.005) {
    return NextResponse.json({ error: `Refund can't exceed £${max.toFixed(2)} for this order.` }, { status: 400 });
  }
  const amount = requested.toFixed(2);

  try {
    const refund = await createWooRefund(order.id, { amount, reason: "Refund from admin orders", apiRefund: true });
    // Confirm to the customer by email (best-effort; a mail failure mustn't fail the refund).
    try {
      await sendRefundEmail({
        to: order.billing.email,
        customerName: order.billing.first_name,
        orderNumber: order.number,
        amount: Number(refund.amount ?? amount),
      });
    } catch (err) {
      console.error("Refund email failed", err);
    }
    // Audit: record who confirmed the refund and when.
    await updateWooOrder(order.id, {
      meta_data: [
        { key: "_refund_confirmed_by", value: session.email },
        { key: "_refund_confirmed_at", value: new Date().toISOString() },
      ],
    });
    return NextResponse.json({
      status: "refunded",
      orderId: order.id,
      number: order.number,
      refundId: refund.id,
      amount: refund.amount ?? amount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "The refund failed. You may need to refund in WordPress." },
      { status: 502 }
    );
  }
}
