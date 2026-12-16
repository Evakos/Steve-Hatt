import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { listCompletedOrdersForYear, updateWooOrder } from "@/lib/woocommerce/orders";
import { isImportedOrder, IMPORTED_ORDER_ERROR } from "@/lib/woocommerce/imported-orders";

const reopenSchema = z.object({ orderNumber: z.string().trim().regex(/^\d+$/) });

/** Moves an order back into the "processing" queue (e.g. one marked complete by mistake or too
 * early). Staff-only. */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = reopenSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Staff type the shop order number, not the WooCommerce ID, so look it up among recent completed
  // orders (this year and last, for January). Imported history can share a number, so skip it.
  const year = new Date().getFullYear();
  const recent = [...(await listCompletedOrdersForYear(year)), ...(await listCompletedOrdersForYear(year - 1))];
  const matches = recent.filter((o) => String(o.number) === parsed.data.orderNumber);
  const order = matches.find((o) => !isImportedOrder(o));
  if (!order) {
    if (matches.length > 0) {
      return NextResponse.json({ error: IMPORTED_ORDER_ERROR }, { status: 403 });
    }
    return NextResponse.json({ error: `No completed order #${parsed.data.orderNumber} found.` }, { status: 404 });
  }
  const updated = await updateWooOrder(order.id, { status: "processing" });

  return NextResponse.json({ status: "reopened", orderId: updated.id, number: updated.number });
}
