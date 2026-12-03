import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, updateWooOrder } from "@/lib/woocommerce/orders";
import type { WooOrderLineItemInput } from "@/lib/woocommerce/types";

const schema = z.object({ orderId: z.number().int().positive() });

/** Recalculates an order's line totals from the "Unit price applied" line meta, then lets
 * WooCommerce recompute the order total. Fixes orders created before the line-item price was set
 * (their totals were base per-kg price x qty instead of the weighed price). Staff-only. */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const order = await getWooOrder(parsed.data.orderId);

  const updates: WooOrderLineItemInput[] = [];
  for (const li of order.line_items) {
    const meta = li.meta_data.find((m) => m.key === "Unit price applied")?.value;
    const match = typeof meta === "string" ? meta.match(/£\s*([\d.]+)/) : null;
    const unit = match ? Number(match[1]) : NaN;
    if (!Number.isFinite(unit)) continue;
    updates.push({
      id: li.id,
      product_id: li.product_id,
      quantity: li.quantity,
      price: unit.toFixed(2),
      subtotal: (unit * li.quantity).toFixed(2),
      total: (unit * li.quantity).toFixed(2),
    });
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "No 'Unit price applied' meta found on this order's line items" }, { status: 400 });
  }

  const updated = await updateWooOrder(order.id, { line_items: updates });

  return NextResponse.json({ status: "recalculated", orderId: updated.id, number: updated.number, total: updated.total });
}
