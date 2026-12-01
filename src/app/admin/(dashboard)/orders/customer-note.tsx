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
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-light">Customer note</p>
        <button
          type="button"
          onClick={clear}
          disabled={clearing}
          aria-label="Remove note"
          title="Remove this note from the order"
          className="-mt-1 -mr-1 p-1 text-text-light transition-colors hover:text-red-600 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="mt-0.5 break-words whitespace-pre-wrap text-sm text-navy">{note}</p>
    </div>
  );
}
