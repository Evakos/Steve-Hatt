"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { WooOrder } from "@/lib/woocommerce/types";

/** Free-text order note (test orders, or anything staff type in WP admin), shown prominently
 * with a button to clear it from the order (e.g. a leftover "TEST ORDER" flag). */
export function CustomerNote({ order }: { order: WooOrder }) {
  const router = useRouter();
  const note = (order.customer_note ?? "").trim();
  const [clearing, setClearing] = useState(false);
  const [hidden, setHidden] = useState(false);

  if (!note || hidden) return null;

  async function clear() {
    setClearing(true);
    try {
      const res = await fetch("/api/admin/clear-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      if (res.ok) {
        setHidden(true);
        router.refresh();
      } else {
        setClearing(false);
      }
    } catch {
      setClearing(false);
    }
  }

  return (
    <div className="bg-sand px-2.5 py-2" style={{ borderRadius: "8px", borderLeft: "3px solid #f27052" }}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-light">Customer note</p>
        <button
          type="button"
          onClick={clear}
          disabled={clearing}
          className="inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-lobster transition-colors hover:bg-lobster/10 hover:text-red-600 disabled:opacity-50"
          style={{ borderRadius: "4px" }}
        >
          <X className="h-3 w-3" />
          {clearing ? "Removing…" : "Remove"}
        </button>
      </div>
      <p className="mt-0.5 break-words whitespace-pre-wrap text-sm text-navy">{note}</p>
    </div>
  );
}
