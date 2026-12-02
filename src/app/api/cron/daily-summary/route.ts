import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { listPendingCaptureOrders, listPendingPreOrders, listProcessingOrders } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";
import { sendDailyOrderSummary, type SummaryOrder, type SummaryGroup } from "@/lib/email/send-daily-summary";

const meta = (order: WooOrder, key: string) => order.meta_data.find((m) => m.key === key)?.value;

/** Order numbers to leave out of the daily summary permanently - e.g. real payment-processor test
 * charges that aren't actual customer orders (so they're not flagged as test orders, but should
 * never be prepared). Add WooCommerce order numbers here. */
const SKIP_ORDER_NUMBERS = new Set(["231"]);

function londonKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function shortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" }).format(d);
}
function todayLabel(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
}
function money(value: unknown): string {
  return Number(String(value).replace(/[^0-9.-]/g, "")).toFixed(2);
}

/**
 * Runs daily via Vercel Cron (see vercel.json). Emails staff a digest of orders due today and the
 * next 7 days, grouped by day. Past-dated orders are left out - those remain in the admin
 * processing queue until marked complete. Read-only: it never changes an order.
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`. Optional `?to=a@b.com,c@d.com` overrides the saved
 * notification addresses - used for a one-off test send.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${getServerEnv().CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const toParam = new URL(request.url).searchParams.get("to");
  const to = toParam ? toParam.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

  // Scheduled runs hit this at both 04:00 and 05:00 UTC (see vercel.json) so the email lands at
  // 05:00 UK time year-round, whether the UK is on GMT or BST. Only the run where the London clock
  // reads 5am actually sends. Manual runs with ?to=... (tests) skip this gate.
  if (!toParam) {
    const londonHour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }).format(new Date())
    );
    if (londonHour !== 5) {
      return NextResponse.json({ status: "skipped", reason: `not 05:00 UK time (London hour ${londonHour})` });
    }
  }

  const all = [...(await listProcessingOrders()), ...(await listPendingCaptureOrders()), ...(await listPendingPreOrders())];
  const seen = new Set<number>();
  const orders = all.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));

  const now = new Date();
  const todayKey = londonKey(now);
  const tomorrowKey = londonKey(new Date(now.getTime() + 86_400_000));
  const horizon = now.getTime() + 7 * 86_400_000;

  const buckets = new Map<string, { label: string; sort: string; orders: SummaryOrder[] }>();
  const overdue: SummaryOrder[] = [];

  for (const order of orders) {
    if (SKIP_ORDER_NUMBERS.has(order.number)) continue;
    const iso = meta(order, "_checkout_slot_date") as string | undefined;
    if (!iso) continue;
    const due = new Date(iso);
    if (Number.isNaN(due.getTime()) || due.getTime() > horizon) continue;

    const key = londonKey(due);
    const fulfilment = (meta(order, "_checkout_fulfilment_type") === "delivery" ? "delivery" : "collection") as
      | "delivery"
      | "collection";
    const slotLabel = meta(order, "_checkout_slot_label") as string | undefined;

    const summary: SummaryOrder = {
      number: order.number,
      time: slotLabel ?? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(due),
      fulfilment,
      customer: `${order.billing.first_name} ${order.billing.last_name}`.trim() || "Customer",
      phone: order.billing.phone,
      total: money(order.total),
      items: order.line_items.length,
      isChristmas: String(meta(order, "_checkout_is_christmas") ?? "") === "true",
    };

    // Past due date but still not marked complete: flag it for a "was this delivered/collected?"
    // check rather than counting it as due in the next 7 days.
    if (key < todayKey) {
      overdue.push({ ...summary, time: `${shortDate(due)}${slotLabel ? ` · ${slotLabel}` : ""}` });
      continue;
    }

    const label = key === todayKey ? "Today" : key === tomorrowKey ? "Tomorrow" : shortDate(due);
    const bucket = buckets.get(key) ?? { label, sort: key, orders: [] };
    bucket.orders.push(summary);
    buckets.set(key, bucket);
  }

  const groups: SummaryGroup[] = [...buckets.values()]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map((b) => ({
      label: b.label,
      orders: b.orders.sort((x, y) => x.number.localeCompare(y.number, undefined, { numeric: true })),
    }));

  const total = groups.reduce((n, g) => n + g.orders.length, 0);
  await sendDailyOrderSummary({ to, groups, overdue, dateLabel: todayLabel() });

  return NextResponse.json({
    status: "sent",
    total,
    overdue: overdue.length,
    to: to ?? "notification addresses",
    groups: groups.map((g) => ({ label: g.label, count: g.orders.length })),
  });
}
