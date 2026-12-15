import Link from "next/link";
import { getResendContacts } from "@/lib/resend-contacts";
import { FIRST_ORDER_YEAR, listOrdersForYear, monthlyRevenueSinceFirstYear, orderTotalsByYear } from "@/lib/woocommerce/orders";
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
type Tab = "sales" | "audience";

function parseTab(raw: string | string[] | undefined): Tab {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === "audience" ? "audience" : "sales";
}

function parseScope(raw: string | string[] | undefined): Scope {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "all") return "all";
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= FIRST_ORDER_YEAR && n <= currentYear() ? n : currentYear();
}

const scopeHref = (s: Scope) =>
  s === "all" ? "/admin/marketing?year=all&tab=sales" : s === currentYear() ? "/admin/marketing" : `/admin/marketing?year=${s}`;

const tabHref = (t: Tab) => (t === "sales" ? "/admin/marketing" : "/admin/marketing?tab=audience");

function StatTile({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: typeof Mail }) {
  return (
    <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
      <div className="flex items-center gap-2 text-text-light">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-semibold tracking-wider uppercase">{label}</span>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <p className="font-serif text-3xl font-bold text-navy">{value}</p>
      </div>
      <p className="mt-1 text-xs text-text-light">{note}</p>
    </div>
  );
}

function computeTopProducts(orders: WooOrder[]): [string, { qty: number; revenue: number }][] {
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

function RevenueLine({ monthly }: { monthly: { month: string; label: string; revenue: number; year: number }[] }) {
  if (monthly.length < 2) {
    return <p className="mt-4 text-sm text-text-light">Not enough history to chart yet.</p>;
  }
  const width = 760;
  const height = 180;
  const padX = 8;
  const padY = 14;
  const max = Math.max(...monthly.map((m) => m.revenue), 1);
  const step = (width - padX * 2) / (monthly.length - 1);
  const y = (v: number) => height - padY - (v / max) * (height - padY * 2);
  const points = monthly.map((m, i) => `${(padX + i * step).toFixed(1)},${y(m.revenue).toFixed(1)}`);
  const peakIndex = monthly.reduce((best, m, i) => (m.revenue > monthly[best].revenue ? i : best), 0);
  const baselines = [0.5, 1];

  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Monthly revenue since 2020">
        {baselines.map((f) => {
          const gy = height - padY - f * (height - padY * 2);
          return (
            <g key={f}>
              <line x1={padX} x2={width - padX} y1={gy} y2={gy} stroke="#e5e7eb" strokeDasharray="3 4" />
              <text x={width - padX} y={gy - 3} textAnchor="end" fontSize="10" fill="#6b7280">{gbp(max * f)}</text>
            </g>
          );
        })}
        <polygon points={`${padX},${height - padY} ${points.join(" ")} ${width - padX},${height - padY}`} fill="#2a9d8f" fillOpacity={0.18} />
        <polyline points={points.join(" ")} fill="none" stroke="#2a9d8f" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={padX + peakIndex * step} cy={y(monthly[peakIndex].revenue)} r="3.5" fill="#e76f51" />
        <text x={Math.min(Math.max(padX + peakIndex * step, 70), width - 70)} y={Math.max(y(monthly[peakIndex].revenue) - 8, 12)} textAnchor="middle" fontSize="10" fontWeight={600} fill="#0f4c5c">
          Peak {gbp(monthly[peakIndex].revenue)} ({new Date(`${monthly[peakIndex].month}-02T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })})
        </text>
      </svg>
      <div className="mt-2 flex justify-between text-[10px] text-text-light">
        {[...new Set(monthly.map((m) => m.year))].map((year) => <span key={year}>{year}</span>)}
      </div>
    </div>
  );
}

export default async function MarketingReportingPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[]; tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const tab = parseTab(params.tab);
  const scope = parseScope(params.year);
  const now = new Date();

  let audience: { loaded: boolean; total: number; unsubscribed: number; subscribed: number; newIn30: number } | null = null;
  let contactsError: string | null = null;
  let ordersError: string | null = null;

  if (tab === "audience") {
    try {
      const contacts = await getResendContacts();
      const since30 = now.getTime() - 30 * DAY;
      const unsubscribed = contacts.filter((c) => c.unsubscribed).length;
      const subscribed = contacts.length - unsubscribed;
      const newIn30 = contacts.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= since30).length;
      audience = { loaded: true, total: contacts.length, unsubscribed, subscribed, newIn30 };
    } catch (e) {
      contactsError = e instanceof Error ? e.message : "Failed to load audience";
    }
  }

  let orders: WooOrder[] = [];
  let monthly: Awaited<ReturnType<typeof monthlyRevenueSinceFirstYear>> = [];
  let totals = new Map<number, { orders: number; gross: number }>();
  if (tab === "sales") {
    try {
      const [t, m] = await Promise.all([
        orderTotalsByYear(FIRST_ORDER_YEAR),
        scope === "all" ? monthlyRevenueSinceFirstYear() : Promise.resolve([] as typeof monthly),
      ]);
      totals = t;
      monthly = m;
      if (scope !== "all") orders = await listOrdersForYear(scope);
    } catch (e) {
      ordersError = e instanceof Error ? e.message : "Failed to load orders";
    }
  }

  const selectedLabel = scope === "all" ? "All years" : String(scope);
  const lifetimeOrders = [...totals.values()].reduce((sum, y) => sum + y.orders, 0);
  const lifetimeRevenue = [...totals.values()].reduce((sum, y) => sum + y.gross, 0);
  const bestYearEntry = [...totals.entries()].sort((a, b) => b[1].gross - a[1].gross)[0] ?? null;
  const bestYear = bestYearEntry ? { year: bestYearEntry[0], gross: bestYearEntry[1].gross } : null;
  const yearTotals = scope === "all" ? null : totals.get(scope);

  const saleBuckets =
    scope === "all"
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
  const orderRevenue = scope === "all" ? lifetimeRevenue : yearTotals?.gross ?? orders.reduce((sum, o) => sum + money(o.total), 0);
  const sale = { orders: orderCount, revenue: orderRevenue, buckets: saleBuckets, top: scope === "all" ? ([] as ReturnType<typeof computeTopProducts>) : computeTopProducts(orders) };
  const averageOrder = sale.orders > 0 ? sale.revenue / sale.orders : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">Marketing &amp; Reporting</h1>
          <p className="mt-1 text-sm text-text-light">Sales and audience, kept separate.</p>
        </div>
        {tab === "audience" && (
          <a
            href="/api/admin/marketing/export"
            className="inline-flex items-center gap-2 bg-navy px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-navy/90"
            style={{ borderRadius: "6px" }}
          >
            <Download className="h-4 w-4" />
            Export emails
          </a>
        )}
      </div>

      <nav className="mt-4 inline-flex rounded-lg border border-border bg-cream p-1" aria-label="Marketing and reporting views">
        <Link
          href={tabHref("sales")}
          aria-current={tab === "sales" ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "sales" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
        >
          Sales
        </Link>
        <Link
          href={tabHref("audience")}
          aria-current={tab === "audience" ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "audience" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
        >
          Audience
        </Link>
      </nav>

      {tab === "sales" && (
        <>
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

          {ordersError && (
            <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800" style={{ borderRadius: "8px" }}>
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <p>{ordersError}</p>
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={scope === "all" ? "Orders (all years)" : `Orders (${selectedLabel})`}
              value={sale.orders.toLocaleString("en-GB")}
              note={`${gbp(sale.revenue)} order value`}
              icon={ShoppingBag}
            />
            <StatTile label="Lifetime orders" value={lifetimeOrders.toLocaleString("en-GB")} note="all years, paid orders" icon={TrendingUp} />
            <StatTile label="Lifetime order value" value={gbp(lifetimeRevenue)} note="all years, paid orders" icon={TrendingUp} />
            <StatTile label="Best year" value={bestYear ? String(bestYear.year) : "-"} note={bestYear ? gbp(bestYear.gross) : ""} icon={TrendingUp} />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="border border-border bg-white p-5 shadow-sm lg:col-span-2" style={{ borderRadius: "12px" }}>
              <div className="flex items-baseline justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{scope === "all" ? "Revenue · all years" : `Revenue · ${selectedLabel}`}</h2>
                <span className="text-sm font-semibold text-navy">
                  {gbp(sale.revenue)}
                  <span className="ml-1 text-xs font-normal text-text-light">{selectedLabel}</span>
                </span>
              </div>
              {scope === "all" ? <RevenueLine monthly={monthly} /> : (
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
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs text-text-light">
                <span>Average order: <strong className="text-navy">{gbp(averageOrder)}</strong></span>
                <span>{sale.orders.toLocaleString("en-GB")} orders</span>
              </div>
            </div>

            <div className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
              <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{scope === "all" ? "Top products · all years" : `Top products · ${selectedLabel}`}</h2>
              {sale.top.length === 0 ? (
                <p className="mt-3 text-sm text-text-light">{scope === "all" ? "Pick a year to see top products." : "No sales in this period."}</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {sale.top.map(([name, v]) => (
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
        </>
      )}

      {tab === "audience" && (
        <>
          <p className="mt-4 text-xs text-text-light">
            Audience figures come from Resend. Campaign open and click reporting will appear here once broadcasts are sent.
          </p>
          {contactsError && (
            <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800" style={{ borderRadius: "8px" }}>
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <p>Audience: {contactsError}</p>
            </div>
          )}
          {audience && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatTile label="Contacts" value={audience.total.toLocaleString("en-GB")} note={`${audience.subscribed.toLocaleString("en-GB")} subscribed`} icon={Mail} />
              <StatTile label="Unsubscribed" value={audience.unsubscribed.toLocaleString("en-GB")} note="opted out" icon={UserCheck} />
              <StatTile label="New (30 days)" value={audience.newIn30.toLocaleString("en-GB")} note="added to marketing" icon={TrendingUp} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
