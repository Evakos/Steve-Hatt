import { getResendContacts } from "@/lib/resend-contacts";
import { wooFetch } from "@/lib/woocommerce/client";
import type { WooOrder } from "@/lib/woocommerce/types";
import { AlertCircle, Download, Mail, ShoppingBag, TrendingUp, UserCheck } from "lucide-react";

const DAY = 86_400_000;

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export default async function MarketingReportingPage() {
  let contacts: Awaited<ReturnType<typeof getResendContacts>> = [];
  let contactsError: string | null = null;
  try {
    contacts = await getResendContacts();
  } catch (e) {
    contactsError = e instanceof Error ? e.message : "Failed to load audience";
  }

  const since30 = Date.now() - 30 * DAY;
  const total = contacts.length;
  const unsubscribed = contacts.filter((c) => c.unsubscribed).length;
  const subscribed = total - unsubscribed;
  const newIn30 = contacts.filter((c) => c.createdAt && new Date(c.createdAt).getTime() >= since30).length;

  // Orders (last 30 days) for a bit of sales reporting.
  let orders: WooOrder[] = [];
  let ordersError: string | null = null;
  try {
    const start = new Date(since30).toISOString();
    orders = await wooFetch<WooOrder[]>("orders", {
      searchParams: { after: start, per_page: 100, status: "any" },
      next: { revalidate: 0 },
    });
  } catch (e) {
    ordersError = e instanceof Error ? e.message : "Failed to load orders";
  }
  const paidStatuses = new Set(["processing", "completed", "on-hold"]);
  const paidOrders = orders.filter((o) => paidStatuses.has(o.status));
  const revenue = paidOrders.reduce((sum, o) => sum + money(o.total), 0);

  const cards = [
    { label: "Contacts", value: total.toLocaleString("en-GB"), note: `${subscribed.toLocaleString("en-GB")} subscribed`, icon: Mail },
    { label: "Unsubscribed", value: unsubscribed.toLocaleString("en-GB"), note: "opted out", icon: UserCheck },
    { label: "New (30 days)", value: newIn30.toLocaleString("en-GB"), note: "added to marketing", icon: TrendingUp },
    { label: "Orders (30 days)", value: paidOrders.length.toLocaleString("en-GB"), note: `£${revenue.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} revenue`, icon: ShoppingBag },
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
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="border border-border bg-white p-5 shadow-sm" style={{ borderRadius: "12px" }}>
              <div className="flex items-center gap-2 text-text-light">
                <Icon className="h-4 w-4" />
                <span className="text-xs font-semibold tracking-wider uppercase">{c.label}</span>
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-navy">{c.value}</p>
              <p className="mt-1 text-xs text-text-light">{c.note}</p>
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-xs text-text-light">
        Marketing contacts (names/emails) are managed in Resend. Campaign open/click reporting will appear here once
        broadcasts are sent from Resend.
      </p>
    </div>
  );
}
