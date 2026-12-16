"use client";

import PendingLink from "../pending-link";

function Tab({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <PendingLink
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-navy text-white" : "text-navy hover:bg-white"
      }`}
    >
      {label}
    </PendingLink>
  );
}

export default function OrderTabs({ active, openHref, completedHref }: { active: "open" | "completed"; openHref: string; completedHref: string }) {
  return (
    <nav className="inline-flex w-fit rounded-lg border border-border bg-cream p-1" aria-label="Order views">
      <Tab href={openHref} label="Open orders" active={active === "open"} />
      <Tab href={completedHref} label="Completed" active={active === "completed"} />
    </nav>
  );
}
