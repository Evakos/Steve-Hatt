import { Clock, Store } from "lucide-react";
import { getOpeningDays } from "@/lib/site-settings";
import { formatClock, openingForDay, todayKey } from "@/lib/opening-hours";

/**
 * Full-width red bar at the very top of the admin on phones and desktop, showing when the shop
 * closes today (or that it is marked closed). Built from the opening hours in Messages & hours.
 */
export default async function ClosingBanner() {
  let days;
  try {
    days = await getOpeningDays();
  } catch {
    return null;
  }

  const today = todayKey();
  const opening = openingForDay(today, days);
  const closed = !opening || opening.closed;

  return (
    <div
      role="status"
      className="flex min-h-10 w-full items-center justify-center gap-2 bg-red-600 px-4 py-2 text-[13px] font-semibold leading-snug text-white"
    >
      {closed ? <Store className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span className="text-center">
        {closed ? (
          <>The shop is marked as <strong>closed today</strong> in Messages &amp; Hours.</>
        ) : (
          <>The shop is due to close today at <strong>{formatClock(opening.closes)}</strong>.</>
        )}
      </span>
    </div>
  );
}
