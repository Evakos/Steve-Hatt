import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, createWooRefund } from "@/lib/woocommerce/orders";
import { sendRefundEmail } from "@/lib/email/send-order-confirmation";

const schema = z.object({ orderId: z.number().int().positive() });

/**
 * Refunds an order by creating a WooCommerce refund (which processes it through the payment
 * gateway, exactly like the WP admin refund screen - so we don't need to talk to Pay360 directly).
 * Refunds the captured amount (or the authorised/order total). Staff-only.
 */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const order = await getWooOrder(parsed.data.orderId);
  if (["refunded", "cancelled", "failed", "trash"].includes(order.status)) {
    return NextResponse.json({ error: `Order is ${order.status} — it can't be refunded.` }, { status: 409 });
  }

  const meta = Object.fromEntries(order.meta_data.map((m) => [m.key, m.value]));
  const raw = meta["_cardstream_captured_amount"] || meta["_cardstream_authorised_amount"] || order.total;
  const amount = String(raw).replace(/[^0-9.]/g, "");
  if (!amount || Number(amount) <= 0) {
    return NextResponse.json({ error: "No refundable amount found for this order." }, { status: 400 });
  }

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
