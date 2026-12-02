"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";

/** One-click bulk opt-in of every existing customer and past-order email. */
export function ImportCustomersButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    const ok = window.confirm(
      "Add every existing customer and past order email to the marketing list?\n\nOnly do this if they've agreed to receive marketing."
    );
    if (!ok) return;

    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/marketing/import-customers", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setMsg(`Added ${data.added} new (found ${data.found}, ${data.total} total).`);
        router.refresh();
      } else {
        setMsg(data.error ?? "Import failed");
      }
    } catch {
      setMsg("Network error, please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="inline-flex items-center gap-2 border border-navy px-4 py-2 text-sm font-medium text-navy transition-colors hover:bg-navy/5 disabled:opacity-50"
        style={{ borderRadius: "6px" }}
      >
        <UserPlus className="h-4 w-4" />
        {busy ? "Importing…" : "Import all customers"}
      </button>
      {msg && <span className="text-xs text-text-light">{msg}</span>}
    </div>
  );
}
