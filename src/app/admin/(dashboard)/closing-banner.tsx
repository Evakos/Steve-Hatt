import { Clock, Store } from "lucide-react";
import { getOpeningDays } from "@/lib/site-settings";
import { formatClock, openingForDay, todayKey } from "@/lib/opening-hours";

/**
 * Reminder shown in the admin while the shop is still open today, built from the opening hours
 * in Messages & hours. Server-rendered per request so it always matches the current date.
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
      className={`mx-auto mb-4 flex max-w-full items-center gap-3 border px-4 py-2.5 text-sm font-medium ${
        closed ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
      style={{ borderRadius: "10px" }}
    >
      {closed ? <Store className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>
        {closed ? (
          <>The shop is marked as <strong>closed today</strong> in Messages &amp; Hours.</>
        ) : (
          <>The shop is due to close today at <strong>{formatClock(opening.closes)}</strong>.</>
        )}
      </span>
    </div>
  );
}
