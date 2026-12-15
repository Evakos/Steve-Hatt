import Link from "next/link";
import { getResendContacts } from "@/lib/resend-contacts";
import { FIRST_ORDER_YEAR, listOrdersForYear, orderTotalsByYear } from "@/lib/woocommerce/orders";
import { AlertCircle, ArrowDownRight, ArrowUpRight, Download, Mail, ShoppingBag, TrendingUp, UserCheck } from "lucide-react";

const DAY = 86_400_000;

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
const gbp = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0);
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

function currentYear(): number {
  return new Date().getFullYear();
}

function parseYear(raw: string | string[] | undefined): number {
  const value = Number.parseInt((Array.isArray(raw) ? raw[0] : raw) ?? "", 10);
  return value >= FIRST_ORDER_YEAR && value <= currentYear() ? value : currentYear();
}

function yearHref(year: number): string {
  return year === currentYear() ? "/admin/marketing" : `/admin/marketing?year=${year}`;
}

export default async function MarketingReportingPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const selectedYear = parseYear((await searchParams).year);
  const now = new Date();
  const current = selectedYear === currentYear();

  let contacts: Awaited<ReturnType<typeof getResendContacts>> = [];
  let contactsError: string | null = null;
  try {
    contacts = await getResendContacts();
  } catch (e) {
    contactsError = e instanceof Error ? e.message : "Failed to load audience";
  }

  let orders: Awaited<ReturnType<typeof listOrdersForYear>> = [];
  let previousOrders: Awaited<ReturnType<typeof listOrdersForYear>> = [];
  let totals = new Map<number, { orders: number; gross: number }>();
  let ordersError: string | null = null;
  try {
    [orders, previousOrders, totals] = await Promise.all([
      listOrdersForYear(selectedYear),
      selectedYear > FIRST_ORDER_YEAR ? listOrdersForYear(selectedYear - 1) : Promise.resolve([]),
      orderTotalsByYear(FIRST_ORDER_YEAR),
    ]);
  } catch (e) {
    ordersError = e instanceof Error ? e.message : "Failed to load orders";
  }

  const comparison = current
    ? previousOrders.filter((order) => {
        const placed = new Date(order.date_created);
        const cutoff = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 23, 59, 59);
        return placed <= cutoff;
      })
    : previousOrders;

  const curRevenue = orders.reduce((sum, o) => sum + money(o.total), 0);
  const prevRevenue = comparison.reduce((sum, o) => sum + money(o.total), 0);
  const orderPct = pct(orders.length, comparison.length);
  const revenuePct = pct(curRevenue, prevRevenue);
  const averageOrder = orders.length > 0 ? curRevenue / orders.length : 0;

  const since30 = now.getTime() - 30 * DAY;
  const total = contacts.length;
  const unsubscribed = contacts.filter((c) => c.unsubscribed).length;
  const subscribed = total - unsubscribed;
  const newIn30 = contacts.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= since30).length;

  const chart = current
    ? Array.from({ length: 14 }, (_, i) => {
        const d = new Date(now.getTime() - (13 - i) * DAY);
        const key = dayKey(d);
        const rev = orders
          .filter((o) => dayKey(new Date(o.date_created)) === key)
          .reduce((sum, o) => sum + money(o.total), 0);
        return { key, label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), revenue: rev };
      })
    : Array.from({ length: 12 }, (_, month) => {
        const d = new Date(Date.UTC(selectedYear, month, 1));
        const rev = orders.filter((o) => new Date(o.date_created).getUTCMonth() === month).reduce((sum, o) => sum + money(o.total), 0);
        return {
          key: `${selectedYear}-${String(month + 1).padStart(2, "0")}`,
          label: d.toLocaleDateString("en-GB", { month: "short" }),
          revenue: rev,
        };
      });
  const maxChart = Math.max(1, ...chart.map((item) => item.revenue));

  const productSource = current ? orders.filter((o) => new Date(o.date_created).getTime() >= since30) : orders;
  const productMap = new Map<string, { qty: number; revenue: number }>();
  for (const o of productSource) {
    for (const li of o.line_items) {
      const entry = productMap.get(li.name) ?? { qty: 0, revenue: 0 };
      entry.qty += li.quantity;
      entry.revenue += money(li.total);
      productMap.set(li.name, entry);
    }
  }
  const topProducts = [...productMap.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6);

  const lifetimeOrders = [...totals.values()].reduce((sum, year) => sum + year.orders, 0);
  const lifetimeRevenue = [...totals.values()].reduce((sum, year) => sum + year.gross, 0);
  const bestYear = [...totals.entries()].sort((a, b) => b[1].gross - a[1].gross)[0];

  const stats = [
    { label: "Contacts", value: total.toLocaleString("en-GB"), note: `${subscribed.toLocaleString("en-GB")} subscribed`, icon: Mail },
    { label: "Unsubscribed", value: unsubscribed.toLocaleString("en-GB"), note: "opted out", icon: UserCheck },
    { label: "New (30 days)", value: newIn30.toLocaleString("en-GB"), note: "added to marketing", icon: TrendingUp },
    {
      label: current ? "Orders (year to date)" : `Orders (${selectedYear})`,
      value: orders.length.toLocaleString("en-GB"),
      note: `${gbp(curRevenue)} order value`,
      icon: ShoppingBag,
      delta: orderPct,
    },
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

      <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Reporting year">
        {Array.from({ length: currentYear() - FIRST_ORDER_YEAR + 1 }, (_, index) => currentYear() - index).map((year) => (
          <Link
            key={year}
            href={yearHref(year)}
            aria-current={year === selectedYear ? "page" : undefined}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${year === selectedYear ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
          >
            {year}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-xs text-text-light">
        Order figures use completed, processing and on-hold orders; refunded orders are excluded. Older years also include the imported history from the old websites and Christmas shop.
      </p>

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
                  <span className={`mb-1 inline-flex items-center gap-0.5 text-xs font-semibold ${s.delta > 0 ? "text-teal" : "text-lobster"}`}>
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

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {[
          ["Lifetime orders", lifetimeOrders.toLocaleString("en-GB")],
          ["Lifetime order value", gbp(lifetimeRevenue)],
          ["Best year", bestYear ? `${bestYear[0]} · ${gbp(bestYear[1].gross)}` : "-"],
        ].map(([label, value]) => (
          <div key={label} className="border border-border bg-white p-4 shadow-sm" style={{ borderRadius: "12px" }}>
            <p className="text-xs font-semibold uppercase tracking-wider text-text-light">{label}</p>
            <p className="mt-1 font-serif text-xl font-bold text-navy">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="border border-border bg-white p-5 shadow-sm lg:col-span-2" style={{ borderRadius: "12px" }}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{current ? "Revenue · last 14 days" : `Revenue · ${selectedYear}`}</h2>
            <span className="text-sm font-semibold text-navy">
              {gbp(curRevenue)}
              <span className="ml-1 text-xs font-normal text-text-light">{current ? "this year" : String(selectedYear)}</span>
            </span>
          </div>
          <div className="mt-4 flex h-40 items-end gap-1.5">
            {chart.map((d) => (
              <div key={d.key} className="flex flex-1 flex-col items-center justify-end" title={`${d.label}: ${gbp(d.revenue)}`}>
                <div className="w-full rounded-t bg-teal/80" style={{ height: `${Math.max(2, (d.revenue / maxChart) * 100)}%`, minHeight: d.revenue > 0 ? 4 : 2 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-text-light">
            <span>{chart[0]?.label}</span>
            <span>{chart.at(-1)?.label}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-text-light">
            <span>Average order: <strong className="text-navy">{gbp(averageOrder)}</strong></span>
            <span className={revenuePct >= 0 ? "text-teal" : "text-lobster"}>
              {revenuePct >= 0 ? "▲" : "▼"} {Math.abs(revenuePct)}% vs {current ? "same period last year" : String(selectedYear - 1)} ({gbp(prevRevenue)})
            </span>
          </div>
        </div>

        <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
          <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{current ? "Top products · 30 days" : `Top products · ${selectedYear}`}</h2>
          {topProducts.length === 0 ? (
            <p className="mt-3 text-sm text-text-light">No sales in this period.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {topProducts.map(([name, v]) => (
                <li key={name} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 truncate text-navy" title={name}>{name}</span>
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
        broadcasts are sent from Resend. Historical figures before November 2026 come from the imported old websites and
        may not include every detail the current reports use.
      </p>
    </div>
  );
}
