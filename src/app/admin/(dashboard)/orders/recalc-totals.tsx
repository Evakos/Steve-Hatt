"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Recalculate order totals from the stored "Unit price applied" meta. Fixes orders created before
 * the line-item price was set (Woo used base per-kg price x qty). Per-order or all-at-once; weighed/
 * captured orders are skipped server-side so final prices aren't overwritten. */
export function RecalcTotals() {
  const router = useRouter();
  const [num, setNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function post(body: unknown) {
    const res = await fetch("/api/admin/recalc-totals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  }

  async function runOne(e: React.FormEvent) {
    e.preventDefault();
    const id = Number(num);
    if (!id) {
      setMsg("Enter an order number");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const { ok, data } = await post({ orderId: id });
      if (ok) {
        setMsg(`Order #${data.number ?? id} recalculated — £${data.total}.`);
        setNum("");
        router.refresh();
      } else setMsg(data.error ?? "Couldn't recalculate that order");
    } catch {
      setMsg("Network error, please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function runAll() {
    if (!window.confirm("Recalculate every order whose total is wrong (weighed/captured orders are skipped)?")) return;
    setBusyAll(true);
    setMsg(null);
    try {
      const { ok, data } = await post({ all: true });
      if (ok) {
        const list = (data.fixed ?? []).map((f: { number: string; to: string }) => `#${f.number}→£${f.to}`).join(", ");
        setMsg(data.count ? `Fixed ${data.count} order(s): ${list}` : "All totals already correct.");
        router.refresh();
      } else setMsg(data.error ?? "Couldn't recalculate");
    } catch {
      setMsg("Network error, please try again.");
    } finally {
      setBusyAll(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={runOne} className="flex flex-wrap items-center gap-2">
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
        </form>
        <button
          type="button"
          onClick={runAll}
          disabled={busyAll}
          className="border border-lobster px-3 py-1.5 text-sm font-medium text-lobster transition-colors hover:bg-lobster/5 disabled:opacity-50"
          style={{ borderRadius: "6px" }}
        >
          {busyAll ? "Fixing all…" : "Fix all wrong totals"}
        </button>
        {msg && <span className="text-xs text-text-light">{msg}</span>}
      </div>
    </div>
  );
}
