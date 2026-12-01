import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { updateWooOrder } from "@/lib/woocommerce/orders";

const clearNoteSchema = z.object({
  orderId: z.number().int().positive(),
});

/** Clears the order's free-text note (WooCommerce "customer provided note"). Used to dismiss
 * stale notes such as a leftover "TEST ORDER" flag on an order that has since gone live. */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = clearNoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const updated = await updateWooOrder(parsed.data.orderId, {
    customer_note: "",
    // Clear the test-order markers too, so a real order placed while the "Test orders" switch was
    // mistakenly on can be restored to a normal order (not just have its note removed).
    meta_data: [
      { key: "_test_order", value: "" },
      { key: "TEST ORDER", value: "" },
    ],
  });
  return NextResponse.json({ status: "cleared", orderId: updated.id });
}
