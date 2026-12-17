import { Clock, Store, ShoppingBag } from "lucide-react";
import { getOpeningDays } from "@/lib/site-settings";
import { areOnlineOrdersClosed, getLastOrderDate, getReopenLabel } from "@/lib/feature-flags";
import { formatClock, openingForDay, todayKey } from "@/lib/opening-hours";

/**
 * Red bar at the top of the admin: today's closing time, whether today is the last day
 * for Christmas orders, and whether online ordering is closed for the Christmas break.
 * Built from the same settings the shop and checkout use.
 */
export default async function ClosingBanner() {
  const [days, lastOrderDate, onlineClosed, reopenLabel] = await Promise.all([
    getOpeningDays().catch(() => []),
    getLastOrderDate().catch(() => ""),
    areOnlineOrdersClosed().catch(() => false),
    getReopenLabel().catch(() => null),
  ]);

  const today = todayKey();
  const opening = openingForDay(today, days);
  const closed = !opening || opening.closed;
  const isLastOrderDay = lastOrderDate === today;

  let message: React.ReactNode;
  let Icon = Clock;
  if (onlineClosed) {
    Icon = ShoppingBag;
    const reopen = reopenLabel ? <> until <strong>{reopenLabel}</strong></> : null;
    message = closed ? (
      <>
        The shop is now <strong>closed for online orders</strong>
        {reopen}, and marked as <strong>closed today</strong> in Messages &amp; Hours.
      </>
    ) : (
      <>
        The shop is now <strong>closed for online orders</strong>
        {reopen}. The physical shop closes today at <strong>{formatClock(opening.closes)}</strong>.
      </>
    );
  } else if (closed) {
    Icon = Store;
    message = <>The shop is marked as <strong>closed today</strong> in Messages &amp; Hours.</>;
  } else if (isLastOrderDay) {
    Icon = ShoppingBag;
    message = <><strong>Today is the last day for Christmas orders.</strong> Online ordering closes at <strong>midnight</strong>. The physical shop closes at <strong>{formatClock(opening.closes)}</strong>.</>;
  } else {
    message = <>The shop is due to close today at <strong>{formatClock(opening.closes)}</strong>.</>;
  }

  return (
    <div
      role="status"
      className="flex min-h-10 w-full items-center justify-center gap-2 bg-red-600 px-4 py-2 text-center text-[13px] font-semibold leading-snug text-white"
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
