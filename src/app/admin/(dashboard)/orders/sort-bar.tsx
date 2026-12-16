"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import { SORT_OPTIONS, type SortId } from "./order-sort";

/** Sort pill with immediate click feedback (spinner while the navigation is in flight). */
function SortPill({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      aria-busy={pending || undefined}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? "bg-navy text-white" : "border border-border bg-white text-navy hover:bg-cream"
      } ${pending ? "opacity-70" : ""}`}
      style={{ borderRadius: "999px" }}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      {children}
    </Link>
  );
}

/** Sort control for the order grid. On phones it collapses to a single native dropdown; on larger
 * screens it shows the full row of pill links, with the current choice filled in. */
export function SortBar({ current, tab = "active" }: { current: SortId; tab?: "active" | "completed" }) {
  const withTab = (href: string) => (tab === "completed" ? `${href}${href.includes("?") ? "&" : "?"}tab=completed` : href);
  const router = useRouter();

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    router.push(withTab(id === "newest" ? "/admin/orders" : `/admin/orders?sort=${id}`));
  }

  return (
    <div className="w-full sm:w-auto">
      {/* Mobile: dropdown */}
      <label className="flex items-center gap-2 sm:hidden">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-light">Sort by</span>
        <div className="relative min-w-0 flex-1">
          <select
            value={current}
            onChange={handleChange}
            className="w-full appearance-none border border-border bg-white py-2 pl-3 pr-10 text-sm text-navy"
            style={{ borderRadius: "8px" }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-navy/60"
          />
        </div>
      </label>

      {/* Desktop: pills */}
      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-light">Sort by</span>
        {SORT_OPTIONS.map((o) => (
          <SortPill key={o.id} href={withTab(o.id === "newest" ? "/admin/orders" : `/admin/orders?sort=${o.id}`)} active={o.id === current}>
            {o.label}
          </SortPill>
        ))}
      </div>
    </div>
  );
}
