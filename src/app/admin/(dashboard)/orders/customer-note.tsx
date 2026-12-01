"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, X } from "lucide-react";
import type { WooOrder } from "@/lib/woocommerce/types";
import { isTestOrder } from "./order-parts";

/**
 * Order notice, driven by the dedicated test-order meta (not the free-text note):
 * - A genuine test order shows a red "Test order" banner with a "Mark as real order" action that
 *   clears the test markers (customer note + `_test_order` + `TEST ORDER` meta) - for the case
 *   where a real order was placed while the Test orders switch was mistakenly on.
 * - Any other free-text note shows the neutral callout with a "Remove" action.
 */
export function CustomerNote({ order }: { order: WooOrder }) {
  const router = useRouter();
  const note = (order.customer_note ?? "").trim();
  const test = isTestOrder(order);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);

  if (hidden || (!test && !note)) return null;

  async function clear() {
    setBusy(true);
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
        setBusy(false);
      }
    } catch {
      setBusy(false);
    }
  }

  if (test) {
    return (
      <div className="bg-red-50 px-2.5 py-2" style={{ borderRadius: "8px", borderLeft: "3px solid #dc2626" }}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700">Test order</p>
          <button
            type="button"
            onClick={clear}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700 transition-colors hover:bg-red-600/10 disabled:opacity-50"
            style={{ borderRadius: "4px" }}
          >
            <ShieldCheck className="h-3 w-3" />
            {busy ? "Updating…" : "Mark as real order"}
          </button>
        </div>
        <p className="mt-0.5 break-words whitespace-pre-wrap text-sm text-navy">
          {note || "Placed while test mode was on. Do not prepare or fulfil."}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-sand px-2.5 py-2" style={{ borderRadius: "8px", borderLeft: "3px solid #f27052" }}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-light">Customer note</p>
        <button
          type="button"
          onClick={clear}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-lobster transition-colors hover:bg-lobster/10 hover:text-red-600 disabled:opacity-50"
          style={{ borderRadius: "4px" }}
        >
          <X className="h-3 w-3" />
          {busy ? "Removing…" : "Remove"}
        </button>
      </div>
      <p className="mt-0.5 break-words whitespace-pre-wrap text-sm text-navy">{note}</p>
    </div>
  );
}
