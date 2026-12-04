"use client";

import { useEffect, useState } from "react";
import type { WooOrder } from "@/lib/woocommerce/types";
import { orderMeta } from "./order-parts";

/** The most we can refund: the captured amount, else authorised, else the order total. */
function refundableMax(order: WooOrder): number {
  const raw = orderMeta(order, "_cardstream_captured_amount") ?? orderMeta(order, "_cardstream_authorised_amount") ?? order.total;
  const n = Number(String(raw ?? "0").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** In-app refund dialog: choose an amount (full or partial) and type the order number to confirm. */
export function RefundDialog({
  order,
  confirming,
  open,
  onClose,
  onRefunded,
}: {
  order: WooOrder;
  confirming?: string;
  open: boolean;
  onClose: () => void;
  onRefunded: () => void;
}) {
  const max = refundableMax(order);
  const [amount, setAmount] = useState(max.toFixed(2));
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset each time the dialog is opened.
  useEffect(() => {
    if (open) {
      setAmount(max.toFixed(2));
      setConfirm("");
      setError(null);
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const amt = Number(amount);
  const amountValid = Number.isFinite(amt) && amt > 0 && amt <= max + 0.001;
  const canSubmit = amountValid && confirm.trim() === String(order.number) && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, amount: Number(amt.toFixed(2)) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onRefunded();
        onClose();
      } else {
        setError(data.error ?? "Refund failed — you may need to refund in WordPress.");
        setBusy(false);
      }
    } catch {
      setError("Network error — try again, or refund in WordPress.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="font-serif text-xl font-bold text-navy">Refund order #{order.number}</h2>
        <p className="mt-1 text-sm text-text-light">
          Up to <strong className="text-navy">£{max.toFixed(2)}</strong> can be refunded. This moves real money via WooCommerce/Pay360.
        </p>
        {confirming && <p className="mt-1 text-xs text-text-light">Confirming as <strong className="text-navy">{confirming}</strong></p>}

        <label className="mt-4 block text-xs font-medium tracking-wide text-navy uppercase">Amount to refund (£)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          max={max.toFixed(2)}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full border border-border px-3 py-2 text-sm text-navy outline-none focus:border-navy"
          style={{ borderRadius: "6px" }}
        />
        {!amountValid && (
          <p className="mt-1 text-xs text-red-600">Enter an amount between £0.01 and £{max.toFixed(2)}.</p>
        )}

        <label className="mt-4 block text-xs font-medium tracking-wide text-navy uppercase">
          Type order number <span className="text-lobster">{order.number}</span> to confirm
        </label>
        <input
          type="text"
          inputMode="numeric"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder={order.number}
          className="mt-1 w-full border border-border px-3 py-2 text-sm text-navy outline-none focus:border-navy"
          style={{ borderRadius: "6px" }}
        />

        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="border border-border px-4 py-2 text-sm font-medium text-navy transition-colors hover:bg-cream disabled:opacity-50"
            style={{ borderRadius: "6px" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ borderRadius: "6px" }}
          >
            {busy ? "Refunding…" : `Refund £${amountValid ? amt.toFixed(2) : "0.00"}`}
          </button>
        </div>
      </form>
    </div>
  );
}
