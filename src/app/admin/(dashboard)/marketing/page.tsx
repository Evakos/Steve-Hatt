import Link from "next/link";
import { getResendContacts } from "@/lib/resend-contacts";
import { FIRST_ORDER_YEAR, listOrdersForYear, orderTotalsByYear } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";
import { AlertCircle, Download, Mail, ShoppingBag, TrendingUp, UserCheck } from "lucide-react";

const DAY = 86_400_000;
const currentYear = () => new Date().getFullYear();
const YEARS = Array.from({ length: currentYear() - FIRST_ORDER_YEAR + 1 }, (_, i) => currentYear() - i);

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
const gbp = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Scope = number | "all";

function parseScope(raw: string | string[] | undefined): Scope {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "all") return "all";
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= FIRST_ORDER_YEAR && n <= currentYear() ? n : currentYear();
}

const scopeHref = (s: Scope) => (s === "all" ? "/admin/marketing?year=all" : s === currentYear() ? "/admin/marketing" : `/admin/marketing?year=${s}`);

function computeTopProducts(orders: WooOrder[]) {
  const productMap = new Map<string, { qty: number; revenue: number }>();
  for (const o of orders) {
    for (const li of o.line_items) {
      const entry = productMap.get(li.name) ?? { qty: 0, revenue: 0 };
      entry.qty += li.quantity;
      entry.revenue += money(li.total);
      productMap.set(li.name, entry);
    }
  }
  return [...productMap.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6);
}

export default async function MarketingReportingPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const scope = parseScope((await searchParams).year);
  const now = new Date();
  const since30 = now.getTime() - 30 * DAY;

  let contacts: Awaited<ReturnType<typeof getResendContacts>> = [];
  let contactsError: string | null = null;
  try {
    contacts = await getResendContacts();
  } catch (e) {
    contactsError = e instanceof Error ? e.message : "Failed to load audience";
  }

  let orders: WooOrder[] = [];
  let ordersError: string | null = null;
  let totals = new Map<number, { orders: number; gross: number }>();
  try {
    totals = await orderTotalsByYear(FIRST_ORDER_YEAR);
    if (scope !== "all") orders = await listOrdersForYear(scope);
  } catch (e) {
    ordersError = e instanceof Error ? e.message : "Failed to load orders";
  }

  const selectedLabel = scope === "all" ? "All years" : String(scope);
  const lifetimeOrders = [...totals.values()].reduce((sum, y) => sum + y.orders, 0);
  const lifetimeRevenue = [...totals.values()].reduce((sum, y) => sum + y.gross, 0);
  const bestYearEntry = [...totals.entries()].sort((a, b) => b[1].gross - a[1].gross)[0] ?? null;
  const bestYear = bestYearEntry ? { year: bestYearEntry[0], gross: bestYearEntry[1].gross } : null;
  const yearTotals = scope === "all" ? null : totals.get(scope);

  const saleBuckets = scope === "all"
    ? YEARS.map((y) => ({ label: String(y), revenue: totals.get(y)?.gross ?? 0 }))
    : Array.from({ length: 12 }, (_, month) => {
        const label = new Date(Date.UTC(scope, month, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
        const revenue = orders
          .filter((o) => new Date(o.date_created).getUTCMonth() === month)
          .reduce((sum, o) => sum + money(o.total), 0);
        return { label, revenue };
      });
  const maxChart = Math.max(1, ...saleBuckets.map((b) => b.revenue));
  const orderCount = scope === "all" ? lifetimeOrders : (yearTotals?.orders ?? orders.length);
  const orderRevenue = scope === "all" ? lifetimeRevenue : (yearTotals?.gross ?? orders.reduce((sum, o) => sum + money(o.total), 0));
  const topProducts = scope === "all" ? [] : computeTopProducts(orders);
  const sale = { orders: orderCount, revenue: orderRevenue, buckets: saleBuckets, top: topProducts };

  const total = contacts.length;
  const unsubscribed = contacts.filter((c) => c.unsubscribed).length;
  const subscribed = total - unsubscribed;
  const newIn30 = contacts.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= since30).length;


  const averageOrder = sale.orders > 0 ? sale.revenue / sale.orders : 0;
  const stats = [
    { label: "Contacts", value: total.toLocaleString("en-GB"), note: `${subscribed.toLocaleString("en-GB")} subscribed`, icon: Mail },
    { label: "Unsubscribed", value: unsubscribed.toLocaleString("en-GB"), note: "opted out", icon: UserCheck },
    { label: "New (30 days)", value: newIn30.toLocaleString("en-GB"), note: "added to marketing", icon: TrendingUp },
    {
      label: scope === "all" ? "Orders (all years)" : `Orders (${selectedLabel})`,
      value: sale.orders.toLocaleString("en-GB"),
      note: `${gbp(sale.revenue)} order value`,
      icon: ShoppingBag,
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

      <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Reporting period">
        <Link
          href="/admin/marketing?year=all"
          aria-current={scope === "all" ? "page" : undefined}
          className={`rounded-md border px-3 py-1.5 text-sm font-medium ${scope === "all" ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
        >
          All
        </Link>
        {YEARS.map((year) => (
          <Link
            key={year}
            href={scopeHref(year)}
            aria-current={scope === year ? "page" : undefined}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${scope === year ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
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
          ["Best year", bestYear ? `${bestYear.year} · ${gbp(bestYear.gross)}` : "-"],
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
            <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{scope === "all" ? "Revenue · all years" : `Revenue · ${selectedLabel}`}</h2>
            <span className="text-sm font-semibold text-navy">
              {gbp(sale.revenue)}
              <span className="ml-1 text-xs font-normal text-text-light">{scope === "all" ? "all years" : selectedLabel}</span>
            </span>
          </div>
          <div className="mt-4 space-y-2">
            {sale.buckets.map((d) => (
              <div key={d.label} className="flex items-center gap-3">
                <span className="w-10 text-xs font-medium text-text-light">{d.label}</span>
                <div className="h-6 flex-1 rounded bg-cream">
                  <div
                    className="h-6 rounded bg-teal/80"
                    style={{ width: d.revenue > 0 ? `${Math.max(2, (d.revenue / maxChart) * 100)}%` : "0%" }}
                  />
                </div>
                <span className="w-20 text-right text-xs font-medium tabular-nums text-navy">{gbp(d.revenue)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-text-light">
            <span>Average order: <strong className="text-navy">{gbp(averageOrder)}</strong></span>
            <span>{sale.orders.toLocaleString("en-GB")} orders</span>
          </div>
        </div>

        <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
          <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{scope === "all" ? "Top products · all years" : `Top products · ${selectedLabel}`}</h2>
          {topProducts.length === 0 ? (
            <p className="mt-3 text-sm text-text-light">{scope === "all" ? "Pick a year to see top products." : "No sales in this period."}</p>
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
