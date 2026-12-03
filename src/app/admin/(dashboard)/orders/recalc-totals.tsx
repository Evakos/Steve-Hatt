"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Recalculates an order's total from its stored "Unit price applied" meta (fixes orders created
 * before line prices were set correctly). Enter the order number and click. */
export function RecalcTotals() {
  const router = useRouter();
  const [num, setNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const id = Number(num);
    if (!id) {
      setMsg("Enter an order number");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/recalc-totals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: id }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg(`Order #${data.number ?? id} recalculated — new total £${data.total}.`);
        setNum("");
        router.refresh();
      } else {
        setMsg(data.error ?? "Couldn't recalculate that order");
      }
    } catch {
      setMsg("Network error, please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={run} className="mt-3 flex flex-wrap items-center gap-2">
      <input
        type="number"
        value={num}
        onChange={(e) => setNum(e.target.value)}
        placeholder="Order #"
        className="w-28 border border-border bg-white px-2 py-1.5 text-sm text-navy"
        style={{ borderRadius: "6px" }}
      />
      <button
        type="submit"
        disabled={busy}
        className="border border-navy px-3 py-1.5 text-sm font-medium text-navy transition-colors hover:bg-navy/5 disabled:opacity-50"
        style={{ borderRadius: "6px" }}
      >
        {busy ? "Fixing…" : "Fix total"}
      </button>
      {msg && <span className="text-xs text-text-light">{msg}</span>}
    </form>
  );
}
