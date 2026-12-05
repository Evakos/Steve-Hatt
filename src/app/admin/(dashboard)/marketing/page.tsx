import { getResendContacts } from "@/lib/resend-contacts";
import { wooFetch } from "@/lib/woocommerce/client";
import type { WooOrder } from "@/lib/woocommerce/types";
import { AlertCircle, ArrowDownRight, ArrowUpRight, Download, Mail, ShoppingBag, TrendingUp, UserCheck } from "lucide-react";

const DAY = 86_400_000;
const PAID = new Set(["processing", "completed", "on-hold"]);

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
const gbp = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0);
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export default async function MarketingReportingPage() {
  let contacts: Awaited<ReturnType<typeof getResendContacts>> = [];
  let contactsError: string | null = null;
  try {
    contacts = await getResendContacts();
  } catch (e) {
    contactsError = e instanceof Error ? e.message : "Failed to load audience";
  }

  const now = Date.now();
  const since30 = now - 30 * DAY;
  const total = contacts.length;
  const unsubscribed = contacts.filter((c) => c.unsubscribed).length;
  const subscribed = total - unsubscribed;
  const newIn30 = contacts.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= since30).length;

  // Orders over the last 60 days (current 30 vs previous 30 for comparison).
  let orders: WooOrder[] = [];
  let ordersError: string | null = null;
  try {
    orders = await wooFetch<WooOrder[]>("orders", {
      searchParams: { after: new Date(now - 60 * DAY).toISOString(), per_page: 100, status: "any" },
      next: { revalidate: 0 },
    });
  } catch (e) {
    ordersError = e instanceof Error ? e.message : "Failed to load orders";
  }

  const paid = orders.filter((o) => PAID.has(o.status));
  const at = (o: WooOrder) => new Date(o.date_created).getTime();
  const curOrders = paid.filter((o) => at(o) >= since30);
  const prevOrders = paid.filter((o) => at(o) < since30 && at(o) >= now - 60 * DAY);
  const curRevenue = curOrders.reduce((s, o) => s + money(o.total), 0);
  const prevRevenue = prevOrders.reduce((s, o) => s + money(o.total), 0);
  const revPct = pct(curRevenue, prevRevenue);
  const orderPct = pct(curOrders.length, prevOrders.length);

  // Daily revenue for the last 14 days.
  const days = 14;
  const daily = Array.from({ length: days }, (_, i) => {
    const d = new Date(now - (days - 1 - i) * DAY);
    const key = dayKey(d);
    const rev = curOrders.filter((o) => dayKey(new Date(o.date_created)) === key).reduce((s, o) => s + money(o.total), 0);
    return { date: d, key, rev };
  });
  const maxDaily = Math.max(1, ...daily.map((d) => d.rev));

  // Top products (current 30 days).
  const productMap = new Map<string, { qty: number; revenue: number }>();
  for (const o of curOrders) {
    for (const li of o.line_items) {
      const entry = productMap.get(li.name) ?? { qty: 0, revenue: 0 };
      entry.qty += li.quantity;
      entry.revenue += money(li.total);
      productMap.set(li.name, entry);
    }
  }
  const topProducts = [...productMap.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6);

  const stats = [
    { label: "Contacts", value: total.toLocaleString("en-GB"), note: `${subscribed.toLocaleString("en-GB")} subscribed`, icon: Mail },
    { label: "Unsubscribed", value: unsubscribed.toLocaleString("en-GB"), note: "opted out", icon: UserCheck },
    { label: "New (30 days)", value: newIn30.toLocaleString("en-GB"), note: "added to marketing", icon: TrendingUp },
    { label: "Orders (30 days)", value: curOrders.length.toLocaleString("en-GB"), note: `${gbp(curRevenue)} revenue`, icon: ShoppingBag, delta: orderPct },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">Marketing &amp; Reporting</h1>
          <p className="mt-1 text-sm text-text-light">Audience and sales at a glance. The contact list itself lives in Resend.</p>
        </div>
        <a
          href="/api/admin/marketing/export"
          className="inline-flex items-center gap-2 bg-navy px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-navy/90"
          style={{ borderRadius: "6px" }}
        >
          <Download className="h-4 w-4" />
          Export emails
        </a>
      </div>

      {(contactsError || ordersError) && (
        <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800" style={{ borderRadius: "8px" }}>
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            {contactsError && <p>Audience: {contactsError}</p>}
            {ordersError && <p>Orders: {ordersError}</p>}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
              <div className="flex items-center gap-2 text-text-light">
                <Icon className="h-4 w-4" />
                <span className="text-xs font-semibold tracking-wider uppercase">{s.label}</span>
              </div>
              <div className="mt-2 flex items-end gap-2">
                <p className="font-serif text-3xl font-bold text-navy">{s.value}</p>
                {typeof s.delta === "number" && s.delta !== 0 && (
                  <span
                    className={`mb-1 inline-flex items-center gap-0.5 text-xs font-semibold ${s.delta > 0 ? "text-teal" : "text-lobster"}`}
                  >
                    {s.delta > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    {Math.abs(s.delta)}%
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-text-light">{s.note}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {/* Revenue chart */}
        <div className="border border-border bg-white p-5 shadow-sm lg:col-span-2" style={{ borderRadius: "12px" }}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">Revenue · last 14 days</h2>
            <span className="text-sm font-semibold text-navy">{gbp(curRevenue)}<span className="ml-1 text-xs font-normal text-text-light">last 30d</span></span>
          </div>
          <div className="mt-4 flex h-40 items-end gap-1.5">
            {daily.map((d) => (
              <div key={d.key} className="flex flex-1 flex-col items-center justify-end" title={`${d.key}: ${gbp(d.rev)}`}>
                <div
                  className="w-full rounded-t bg-teal/80"
                  style={{ height: `${Math.max(2, (d.rev / maxDaily) * 100)}%`, minHeight: d.rev > 0 ? 4 : 2 }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-text-light">
            <span>{daily[0]?.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            <span>Today</span>
          </div>
          <div className="mt-3 flex items-center gap-4 border-t border-border pt-3 text-xs text-text-light">
            <span>Revenue (30d): <strong className="text-navy">{gbp(curRevenue)}</strong></span>
            <span className={revPct >= 0 ? "text-teal" : "text-lobster"}>
              {revPct >= 0 ? "▲" : "▼"} {Math.abs(revPct)}% vs previous 30d ({gbp(prevRevenue)})
            </span>
          </div>
        </div>

        {/* Top products */}
        <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
          <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">Top products · 30 days</h2>
          {topProducts.length === 0 ? (
            <p className="mt-3 text-sm text-text-light">No sales in the last 30 days.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {topProducts.map(([name, v]) => (
                <li key={name} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 truncate text-navy">{name}</span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold text-navy">{gbp(v.revenue)}</span>
                    <span className="block text-[11px] text-text-light">{v.qty} sold</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="mt-6 text-xs text-text-light">
        Marketing contacts (names/emails) are managed in Resend. Campaign open/click reporting will appear here once
        broadcasts are sent from Resend.
      </p>
    </div>
  );
}
