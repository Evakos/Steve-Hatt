import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, updateWooOrder } from "@/lib/woocommerce/orders";
import { isImportedOrder, IMPORTED_ORDER_ERROR } from "@/lib/woocommerce/imported-orders";
import { sendOrderCompleteEmail } from "@/lib/email/send-order-confirmation";

const completeRequestSchema = z.object({
  orderId: z.number().int().positive(),
});

export async function POST(request: Request) {
  // Defense-in-depth: proxy.ts already gates /api/admin/*, but per the framework's own guidance
  // a matcher/route refactor could silently drop that coverage, so re-check here too.
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => null);
  const parsed = completeRequestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }
  const { orderId } = parsed.data;

  const order = await getWooOrder(orderId);
  if (isImportedOrder(order)) {
    return NextResponse.json({ error: IMPORTED_ORDER_ERROR }, { status: 403 });
  }
  if (order.status !== "processing") {
    return NextResponse.json({ error: `Order is not awaiting completion (status: ${order.status})` }, { status: 409 });
  }

  // Don't allow completing an order before its collection/delivery date. Without this, a future
  // order (e.g. a Christmas order for 23 Dec) can be marked complete days early, which sends the
  // customer a "your order has been collected/delivered" email long before it's actually due.
  const slotIso = order.meta_data.find((m) => m.key === "_checkout_slot_date")?.value;
  if (typeof slotIso === "string") {
    const due = new Date(slotIso);
    if (!Number.isNaN(due.getTime())) {
      const londonDate = (d: Date) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
      if (londonDate(due) > londonDate(new Date())) {
        return NextResponse.json(
          { error: "This order isn't due yet - mark it complete on its collection/delivery date." },
          { status: 409 }
        );
      }
    }
  }

  const updated = await updateWooOrder(orderId, { status: "completed" });

  const fulfilmentType = order.meta_data.find((m) => m.key === "_checkout_fulfilment_type")?.value as
    | "delivery"
    | "collection"
    | undefined;

  // A failed email shouldn't fail marking the order complete.
  await sendOrderCompleteEmail({
    to: order.billing.email,
    customerName: order.billing.first_name,
    orderNumber: updated.number,
    fulfilmentType: fulfilmentType ?? "collection",
  });

  return NextResponse.json({ status: "completed", orderId: updated.id, orderNumber: updated.number });
}
