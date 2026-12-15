"use client";

import { useEffect } from "react";

/** Records that the signed-in admin has viewed the Orders page, so the sidebar badge only counts orders that arrived after this. */
export default function MarkOrdersSeen() {
  useEffect(() => {
    fetch("/api/admin/orders/seen", { method: "POST" }).catch(() => {
      // badge falls back to the last 24h if this fails
    });
  }, []);
  return null;
}
