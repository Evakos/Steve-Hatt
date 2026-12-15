import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, updateWooOrder } from "@/lib/woocommerce/orders";
import { isImportedOrder, IMPORTED_ORDER_ERROR } from "@/lib/woocommerce/imported-orders";

const reopenSchema = z.object({ orderId: z.number().int().positive() });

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

  const order = await getWooOrder(parsed.data.orderId);
  if (isImportedOrder(order)) {
    return NextResponse.json({ error: IMPORTED_ORDER_ERROR }, { status: 403 });
  }
  const updated = await updateWooOrder(order.id, { status: "processing" });

  return NextResponse.json({ status: "reopened", orderId: updated.id, number: updated.number });
}
