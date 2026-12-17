import PendingLink from "../pending-link";
import { getResendContacts } from "@/lib/resend-contacts";
import { FIRST_ORDER_YEAR, listOrdersForYear, monthlyRevenueSinceFirstYear } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";
import RevenueChart from "./revenue-chart";
import { AlertCircle, Download, Mail, ShoppingBag, TrendingUp, UserCheck } from "lucide-react";

const DAY = 86_400_000;
const currentYear = () => new Date().getFullYear();
const YEARS = Array.from({ length: currentYear() - FIRST_ORDER_YEAR + 1 }, (_, i) => currentYear() - i);

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
const gbp = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type ChristmasYoyRow = { year: number; orders: number; revenue: number; prevYear: number | null; revenuePct: number | null; ordersPct: number | null };

/** Christmas totals per year with the change against the previous year on record. */
function christmasYoy(christmas: { year: number; orders: number; revenue: number }[]): ChristmasYoyRow[] {
  const sorted = [...christmas].sort((a, b) => a.year - b.year);
  return sorted.map((entry, i) => {
    const prev = sorted[i - 1];
    return {
      ...entry,
      prevYear: prev ? prev.year : null,
      revenuePct: prev && prev.revenue > 0 ? ((entry.revenue - prev.revenue) / prev.revenue) * 100 : null,
      ordersPct: prev && prev.orders > 0 ? ((entry.orders - prev.orders) / prev.orders) * 100 : null,
    };
  });
}

const pct = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
const pctClass = (value: number | null) => (value === null ? "text-text-light" : value >= 0 ? "text-teal" : "text-lobster");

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
  let monthly: Awaited<ReturnType<typeof monthlyRevenueSinceFirstYear>> = { months: [], christmas: [] };
  if (tab === "sales") {
    try {
      const [m, o] = await Promise.all([
        monthlyRevenueSinceFirstYear(),
        scope === "all" ? Promise.resolve([] as WooOrder[]) : listOrdersForYear(scope),
      ]);
      monthly = m;
      orders = o;
    } catch (e) {
      ordersError = e instanceof Error ? e.message : "Failed to load orders";
    }
  }

  const selectedLabel = scope === "all" ? "All years" : String(scope);
  const months = monthly.months;
  const lifetimeOrders = months.reduce((sum, m) => sum + m.orders, 0);
  const lifetimeRevenue = months.reduce((sum, m) => sum + m.revenue, 0);
  const yearlyTotals = new Map<number, number>();
  for (const m of months) yearlyTotals.set(m.year, (yearlyTotals.get(m.year) ?? 0) + m.revenue);
  const bestYearEntry = [...yearlyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
  const bestYear = bestYearEntry ? { year: bestYearEntry[0], gross: bestYearEntry[1] } : null;
  const bestChristmas = [...monthly.christmas].sort((a, b) => b.revenue - a.revenue)[0] ?? null;
  const christmasOrdersAllTime = monthly.christmas.reduce((sum, c) => sum + c.orders, 0);
  const christmasRevenueAllTime = monthly.christmas.reduce((sum, c) => sum + c.revenue, 0);
  const christmasRows = christmasYoy(monthly.christmas);
  const latestChristmas = christmasRows[christmasRows.length - 1] ?? null;
  const bestChristmasRow = bestChristmas ? christmasRows.find((row) => row.year === bestChristmas.year) ?? null : null;
  const bestChristmasNote =
    bestChristmas && bestChristmasRow
      ? `${gbp(bestChristmas.revenue)} · ${bestChristmas.orders} orders${
          bestChristmasRow.revenuePct !== null
            ? ` · ${pct(bestChristmasRow.revenuePct)} revenue${bestChristmasRow.prevYear ? ` vs ${bestChristmasRow.prevYear}` : ""}`
            : ""
        }`
      : bestChristmas
        ? `${gbp(bestChristmas.revenue)} · ${bestChristmas.orders} orders`
        : "No Christmas orders yet";

  const selectedMonths = scope === "all" ? months : months.filter((m) => m.year === scope);
  const saleBuckets = selectedMonths.map((m) => ({ label: m.label, revenue: m.revenue }));
  const maxChart = Math.max(1, ...saleBuckets.map((b) => b.revenue));
  const orderCount = selectedMonths.reduce((sum, m) => sum + m.orders, 0);
  const orderRevenue = selectedMonths.reduce((sum, m) => sum + m.revenue, 0);
  const sale = { orders: orderCount, revenue: orderRevenue, buckets: saleBuckets, top: scope === "all" ? ([] as ReturnType<typeof computeTopProducts>) : computeTopProducts(orders) };
  const averageOrder = sale.orders > 0 ? sale.revenue / sale.orders : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">Marketing &amp; Reporting</h1>
          <p className="mt-1 text-sm text-text-light">Sales and audience, kept separate.</p>
        </div>
        <div className="flex items-center gap-3">
          <nav className="inline-flex rounded-lg border border-border bg-cream p-1" aria-label="Marketing and reporting views">
            <PendingLink
              href={tabHref("sales")}
              aria-current={tab === "sales" ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "sales" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
            >
              Sales
            </PendingLink>
            <PendingLink
              href={tabHref("audience")}
              aria-current={tab === "audience" ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "audience" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
            >
              Audience
            </PendingLink>
          </nav>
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
      </div>

      {tab === "sales" && (
        <>
          <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Reporting period">
            <PendingLink
              href="/admin/marketing?year=all"
              aria-current={scope === "all" ? "page" : undefined}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium ${scope === "all" ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
            >
              All
            </PendingLink>
            {YEARS.map((year) => (
              <PendingLink
                key={year}
                href={scopeHref(year)}
                aria-current={scope === year ? "page" : undefined}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium ${scope === year ? "border-navy bg-navy text-white" : "border-border text-navy hover:bg-cream"}`}
              >
                {year}
              </PendingLink>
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

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatTile
              label={scope === "all" ? "Orders (all years)" : `Orders (${selectedLabel})`}
              value={sale.orders.toLocaleString("en-GB")}
              note={`${gbp(sale.revenue)} order value`}
              icon={ShoppingBag}
            />
            <StatTile label="Lifetime orders" value={lifetimeOrders.toLocaleString("en-GB")} note="all years, paid orders" icon={TrendingUp} />
            <StatTile label="Lifetime order value" value={gbp(lifetimeRevenue)} note="all years, paid orders" icon={TrendingUp} />
            <StatTile label="Best year" value={bestYear ? String(bestYear.year) : "-"} note={bestYear ? gbp(bestYear.gross) : ""} icon={TrendingUp} />
            <StatTile label="Best Christmas" value={bestChristmas ? String(bestChristmas.year) : "-"} note={bestChristmasNote} icon={TrendingUp} />
          </div>
          <p className="mt-2 text-xs text-text-light">
            Christmas orders (flagged as Christmas, including the old Christmas shop): {christmasOrdersAllTime.toLocaleString("en-GB")} orders · {gbp(christmasRevenueAllTime)} all time.
          </p>

          {christmasRows.length > 0 && (
            <div className="mt-4 border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">Christmas orders · year on year</h2>
                {latestChristmas && latestChristmas.revenuePct !== null && (
                  <p className="text-xs text-text-light">
                    {latestChristmas.year} vs previous year:{" "}
                    <strong className={pctClass(latestChristmas.revenuePct)}>{pct(latestChristmas.revenuePct)} revenue</strong>
                    {latestChristmas.ordersPct !== null && (
                      <>
                        {" "}· <strong className={pctClass(latestChristmas.ordersPct)}>{pct(latestChristmas.ordersPct)}</strong> orders
                      </>
                    )}
                  </p>
                )}
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-[11px] font-semibold tracking-wide text-text-light uppercase">
                      <th className="py-2 pr-4">Year</th>
                      <th className="py-2 pr-4 text-right">Christmas orders</th>
                      <th className="py-2 pr-4 text-right">Revenue</th>
                      <th className="py-2 pr-4 text-right">Revenue YoY</th>
                      <th className="py-2 text-right">Orders YoY</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {christmasRows.map((row) => (
                      <tr key={row.year}>
                        <td className="py-2 pr-4 font-medium text-navy">{row.year}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-navy">{row.orders.toLocaleString("en-GB")}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-navy">{gbp(row.revenue)}</td>
                        <td className={`py-2 pr-4 text-right font-semibold tabular-nums ${pctClass(row.revenuePct)}`}>{row.revenuePct === null ? "—" : pct(row.revenuePct)}</td>
                        <td className={`py-2 text-right font-semibold tabular-nums ${pctClass(row.ordersPct)}`}>{row.ordersPct === null ? "—" : pct(row.ordersPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="border border-border bg-white p-5 shadow-sm lg:col-span-2" style={{ borderRadius: "12px" }}>
              <div>
                <h2 className="text-xs font-semibold tracking-wider text-text-light uppercase">{scope === "all" ? "Revenue · all years" : `Revenue · ${selectedLabel}`}</h2>
                <p className="mt-1 font-serif text-2xl font-bold leading-none text-navy">{gbp(sale.revenue)}</p>
                <p className="mt-1 text-xs text-text-light">{scope === "all" ? "Lifetime, refunds excluded" : `Completed, processing and on-hold orders placed in ${scope}`}</p>
              </div>
              {scope === "all" ? <RevenueChart monthly={months} /> : (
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
