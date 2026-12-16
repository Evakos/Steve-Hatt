"use client";

import PendingLink from "./pending-link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  ClipboardList,
  ShoppingBasket,
  Package,
  BookOpen,
  CalendarDays,
  MessageSquareText,
  Megaphone,
  Users,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/christmas-buying", label: "Christmas Buying", icon: ShoppingBasket },
  { href: "/admin/slots", label: "Delivery Slots", icon: CalendarDays },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/contact-messages", label: "Contact Messages", icon: MessageSquareText },
  { href: "/admin/marketing", label: "Marketing & Reporting", icon: Megaphone },
  { href: "/admin/staff", label: "Staff & Roles", icon: Users },
  { href: "/admin/site-settings", label: "Messages & Hours", icon: MessageSquareText },
  { href: "/admin/guide", label: "Guide", icon: BookOpen },
] as const;

export default function AdminSidebar({ role, openOrders = 0 }: { role?: string; openOrders?: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [open, setOpen] = useState(false);
  const items = NAV_ITEMS.filter(({ href }) => href !== "/admin/staff" || role === "super_admin");

  async function handleLogout() {
    setSigningOut(true);
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const brand = (
    <div className="px-2">
      <a
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        title="Open the website's front page"
        className="block font-serif text-lg font-bold text-white hover:underline"
      >
        Steve Hatt
      </a>
      <p className="text-xs tracking-widest text-white/50 uppercase">Admin</p>
    </div>
  );

  const nav = (
    <nav className="mt-8 flex-1 space-y-1 overflow-y-auto">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const showBadge = href === "/admin/orders" && openOrders > 0;
        return (
          <PendingLink
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
              active ? "bg-white/10 font-medium text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
            style={{ borderRadius: "6px" }}
          >
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            {showBadge && (
              <span
                className="rounded-md bg-lobster px-2 py-0.5 text-[11px] font-bold leading-none text-white"
                aria-label={`${openOrders} new order${openOrders === 1 ? "" : "s"}`}
                title={`${openOrders} order${openOrders === 1 ? "" : "s"} waiting to be prepared`}
              >
                {openOrders} New
              </span>
            )}
          </PendingLink>
        );
      })}
      <div className="mt-3 border-t border-white/10 pt-3">
        <a
          href="https://api.stevehattfishmongers.co.uk/wp-admin"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3 py-2 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
          style={{ borderRadius: "6px" }}
        >
          <ExternalLink className="h-4 w-4" />
          WordPress Admin
        </a>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3 py-2 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
          style={{ borderRadius: "6px" }}
        >
          <ExternalLink className="h-4 w-4" />
          View website
        </a>
      </div>
    </nav>
  );

  const signOut = (
    <div className="mt-auto border-t border-white/10 pt-4">
      <button
        type="button"
        onClick={handleLogout}
        disabled={signingOut}
        className="flex w-full items-center justify-center gap-2 bg-red-600 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
        style={{ borderRadius: "6px" }}
      >
        <LogOut className="h-4 w-4" />
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between bg-navy px-4 py-3 text-white shadow-md lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="-ml-2 p-2 hover:bg-white/10"
          style={{ borderRadius: "6px" }}
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-serif text-base font-bold">Steve Hatt Admin</span>
        <span className="w-9" aria-hidden="true" />
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />
          <aside className="absolute left-0 top-0 flex h-full w-64 max-w-[80vw] flex-col bg-navy px-4 py-6 shadow-xl">
            <div className="flex items-start justify-between">
              {brand}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
                style={{ borderRadius: "6px" }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {signOut}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy px-4 py-6 lg:flex">
        {brand}
        {nav}
        {signOut}
      </aside>
    </>
  );
}
