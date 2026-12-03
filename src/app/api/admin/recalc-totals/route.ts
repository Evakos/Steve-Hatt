import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getWooOrder, updateWooOrder, listProcessingOrders, listPendingCaptureOrders, listPendingPreOrders } from "@/lib/woocommerce/orders";
import type { WooOrder, WooOrderLineItemInput } from "@/lib/woocommerce/types";

const schema = z.union([z.object({ orderId: z.number().int().positive() }), z.object({ all: z.literal(true) })]);

function unitPriceApplied(li: WooOrder["line_items"][number]): number | null {
  const meta = li.meta_data.find((m) => m.key === "Unit price applied")?.value;
  const match = typeof meta === "string" ? meta.match(/£\s*([\d.]+)/) : null;
  const v = match ? Number(match[1]) : NaN;
  return Number.isFinite(v) ? v : null;
}

/** Recalculates an order from its line "Unit price applied" meta. Returns the updates, or null if
 * nothing to do / not safe (captured/weighed orders are left alone). */
function buildUpdates(order: WooOrder): { updates: WooOrderLineItemInput[]; total: number } | null {
  // Leave orders that were actually weighed/captured at their final amount.
  if (order.meta_data.some((m) => m.key === "_cardstream_captured_amount" && m.value)) return null;

  const shipping = Number(order.shipping_total ?? 0) || 0;
  const updates: WooOrderLineItemInput[] = [];
  let total = shipping;

  for (const li of order.line_items) {
    const unit = unitPriceApplied(li);
    if (unit === null) return null;
    const lineTotal = unit * li.quantity;
    total += lineTotal;
    updates.push({
      id: li.id,
      product_id: li.product_id,
      quantity: li.quantity,
      price: unit.toFixed(2),
      subtotal: lineTotal.toFixed(2),
      total: lineTotal.toFixed(2),
    });
  }

  if (updates.length === 0) return null;
  if (Math.abs(total - Number(order.total)) <= 0.005) return null; // already correct
  return { updates, total };
}

/**
 * Recalculates order total(s) from the line "Unit price applied" meta. Either a single order
 * ({ orderId }) or every affected order in the live queues ({ all: true }). Orders already
 * weighed/captured (which have a captured amount) are skipped so final prices aren't overwritten.
 */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if ("orderId" in parsed.data) {
    const order = await getWooOrder(parsed.data.orderId);
    const plan = buildUpdates(order);
    if (!plan) {
      return NextResponse.json({ error: "No fix needed (already correct, or weighed/captured)" }, { status: 400 });
    }
    const updated = await updateWooOrder(order.id, { line_items: plan.updates });
    return NextResponse.json({ status: "recalculated", orderId: updated.id, number: updated.number, total: updated.total });
  }

  // Bulk: fetch the live queues, fix any that need it.
  const all = [...(await listProcessingOrders()), ...(await listPendingCaptureOrders()), ...(await listPendingPreOrders())];
  const seen = new Set<number>();
  const orders = all.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));

  const fixed: { number: string; from: string; to: string }[] = [];
  for (const order of orders) {
    const plan = buildUpdates(order);
    if (!plan) continue;
    const updated = await updateWooOrder(order.id, { line_items: plan.updates });
    fixed.push({ number: order.number, from: order.total, to: updated.total });
  }

  return NextResponse.json({ status: "done", fixed, count: fixed.length });
}
