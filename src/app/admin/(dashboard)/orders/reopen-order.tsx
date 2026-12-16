"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Small tool to put an order back into the processing queue by number (e.g. one completed by
 * mistake, or too early). */
export function ReopenOrder() {
  const router = useRouter();
  const [num, setNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const orderNumber = num.trim();
    if (!/^\d+$/.test(orderNumber)) {
      setMsg("Enter an order number");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg(`Order #${data.number ?? orderNumber} reopened to processing.`);
        setNum("");
        router.refresh();
      } else {
        setMsg(data.error ?? "Couldn't reopen that order");
      }
    } catch {
      setMsg("Network error, please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={run} className="ml-auto flex flex-wrap items-center gap-2">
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
        {busy ? "Reopening…" : "Reopen order"}
      </button>
      {msg && <span className="text-xs text-text-light">{msg}</span>}
    </form>
  );
}
