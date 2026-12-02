import { NextResponse } from "next/server";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { wooFetch } from "@/lib/woocommerce/client";
import type { WooCustomer, WooOrder } from "@/lib/woocommerce/types";
import { getMarketingContacts, importMarketingContacts } from "@/lib/marketing-list";

// Never add shop/system addresses to the customer marketing list.
const INTERNAL = new Set([
  "orders@stevehattfishmongers.co.uk",
  "marslandfishsuppliesltd@hotmail.com",
  "info@evakos.io",
]);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PER_PAGE = 100;

async function collectEmails(): Promise<string[]> {
  const emails = new Set<string>();

  // WooCommerce customer accounts.
  for (let page = 1; page <= 50; page++) {
    const batch = await wooFetch<WooCustomer[]>("customers", {
      searchParams: { per_page: PER_PAGE, page },
      next: { revalidate: 0 },
    });
    if (batch.length === 0) break;
    for (const c of batch) if (c.email) emails.add(c.email);
    if (batch.length < PER_PAGE) break;
  }

  // Billing emails from real orders (covers guest checkouts too). Skips test orders and
  // cancelled/failed ones.
  for (let page = 1; page <= 50; page++) {
    const batch = await wooFetch<WooOrder[]>("orders", {
      searchParams: { per_page: PER_PAGE, page, status: "any", orderby: "date", order: "desc" },
      next: { revalidate: 0 },
    });
    if (batch.length === 0) break;
    for (const o of batch) {
      const isTest = o.meta_data.some((m) => m.key === "_test_order" && String(m.value).toLowerCase() === "yes");
      if (isTest) continue;
      if (["cancelled", "failed", "trash"].includes(o.status)) continue;
      if (o.billing?.email) emails.add(o.billing.email);
    }
    if (batch.length < PER_PAGE) break;
  }

  return [...emails].map((e) => e.trim().toLowerCase()).filter((e) => EMAIL.test(e) && !INTERNAL.has(e));
}

/** Bulk-opts every existing customer / past-order email into the marketing list. Staff-only. */
export async function POST() {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const emails = await collectEmails();
  const added = await importMarketingContacts(emails, "customer-import");
  const total = (await getMarketingContacts()).length;

  return NextResponse.json({ status: "done", found: emails.length, added, total });
}
