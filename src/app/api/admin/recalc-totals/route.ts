import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, updateWooOrder } from "@/lib/woocommerce/orders";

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

  const updates = order.line_items
    .map((li) => {
      const meta = li.meta_data.find((m) => m.key === "Unit price applied")?.value;
      const match = typeof meta === "string" ? meta.match(/£\s*([\d.]+)/) : null;
      const unit = match ? Number(match[1]) : NaN;
      if (!Number.isFinite(unit)) return null;
      const total = (unit * li.quantity).toFixed(2);
      return { id: li.id, price: unit.toFixed(2), subtotal: total, total };
    })
    .filter((x): x is { id: number; price: string; subtotal: string; total: string } => x !== null);

  if (updates.length === 0) {
    return NextResponse.json({ error: "No 'Unit price applied' meta found on this order's line items" }, { status: 400 });
  }

  const updated = await updateWooOrder(order.id, { line_items: updates });

  return NextResponse.json({ status: "recalculated", orderId: updated.id, number: updated.number, total: updated.total });
}
