import type { WooOrder } from "./types";

/** The old websites' orders, imported as history. They have no payment, slot or product links, so
 * nothing in the admin may refund, reopen, capture or email for them. */
export const IMPORTED_ORDER_ERROR = "This order was imported from the old website as history, so it can't be changed here.";

export function importedOrderLabel(order: Pick<WooOrder, "meta_data">): string | null {
  const source = order.meta_data.find((m) => m.key === "_imported_from")?.value;
  if (typeof source !== "string" || source.trim() === "") return null;
  return source.trim().startsWith("christmas.") ? "From the old Christmas shop" : "From the old website";
}

export function isImportedOrder(order: Pick<WooOrder, "meta_data">): boolean {
  return importedOrderLabel(order) !== null;
}
