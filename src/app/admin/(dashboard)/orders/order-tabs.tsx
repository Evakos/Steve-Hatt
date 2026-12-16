"use client";

import Link, { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

function Tab({ href, label, active }: { href: string; label: string; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-navy text-white" : "text-navy hover:bg-white"
      } ${pending ? "opacity-70" : ""}`}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      {label}
    </Link>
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
