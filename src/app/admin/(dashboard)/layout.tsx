import { redirect } from "next/navigation";
import { isStaffAuthenticated, getAdminSession } from "@/lib/staff-auth";
import AdminSidebar from "./admin-sidebar";
import ClosingBanner from "./closing-banner";
import { countOpenOrders } from "@/lib/woocommerce/orders";
import { getOrdersLastSeen } from "@/lib/admin-seen";

/**
 * Gates every page in this route group (Orders, Products) and provides the persistent sidebar -
 * a second, structural layer of defense alongside proxy.ts's matcher-based gate (see proxy.ts's
 * own "Good to know" note on why matcher coverage alone isn't trusted). /admin/login sits outside
 * this group deliberately, so it never gets wrapped in the authenticated dashboard shell.
 */
export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isStaffAuthenticated())) {
    redirect("/admin/login");
  }
  const session = await getAdminSession();
  const lastSeen = session?.email ? await getOrdersLastSeen(session.email) : null;
  const openOrders = await countOpenOrders(lastSeen);

  return (
    <div className="min-h-screen bg-cream lg:flex">
      <AdminSidebar role={session?.role} openOrders={openOrders} />
      <main className="min-w-0 flex-1">
        <div className="w-full px-4 pb-10 pt-20 sm:px-6 lg:px-8 lg:py-10">
          <ClosingBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
