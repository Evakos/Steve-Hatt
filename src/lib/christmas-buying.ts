import "server-only";
import { FIRST_ORDER_YEAR, listCompletedOrdersForYear, listPendingCaptureOrders, listProcessingOrders } from "@/lib/woocommerce/orders";
import type { WooOrder } from "@/lib/woocommerce/types";

type Line = WooOrder["line_items"][number];

export interface BuyingRow {
  key: string;
  product: string;
  preparation: string;
  specification: string;
  quantity: number;
  estimatedKg: number;
  weightLines: number;
  value: number;
  orders: Set<string>;
}

export interface ChristmasBuyingList {
  year: number;
  /** True when the list is for this year's still-open Christmas orders rather than a completed year's history. */
  current: boolean;
  rows: BuyingRow[];
  orderCount: number;
  totalUnits: number;
  totalEstimatedKg: number;
  totalValue: number;
  loadError: string | null;
}

export function currentYear(): number {
  return new Date().getFullYear();
}

export function parseYear(raw: string | string[] | undefined): number {
  const value = Number.parseInt((Array.isArray(raw) ? raw[0] : raw) ?? "", 10);
  return value >= FIRST_ORDER_YEAR && value <= currentYear() ? value : currentYear();
}

function isChristmasCompleted(order: WooOrder): boolean {
  return order.status === "completed" && isChristmas(order);
}

function metaValue(order: WooOrder, key: string): string {
  const value = order.meta_data.find((item) => item.key === key)?.value;
  return value == null ? "" : String(value);
}

function lineMeta(line: Line, key: string): string {
  const value = line.meta_data.find((item) => item.key === key)?.value;
  return value == null ? "" : String(value);
}

function isChristmas(order: WooOrder): boolean {
  return metaValue(order, "_checkout_is_christmas") === "true";
}

function humaniseKey(key: string): string {
  return key
    .replace(/[-_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function lineSpecification(line: Line): string {
  return line.meta_data
    .filter((item) => {
      const key = item.key.toLowerCase();
      return (
        !key.startsWith("_") &&
        item.key !== "Preparation" &&
        item.key !== "Unit price applied" &&
        item.key !== "Weight (estimated)"
      );
    })
    .map((item) => `${humaniseKey(item.key)}: ${String(item.value)}`)
    .join(" · ");
}

function parseWeightKg(value: string): number | null {
  const match = value.match(/[\d.]+/);
  if (!match) return null;
  const kg = Number(match[0]);
  return Number.isFinite(kg) ? kg : null;
}

function parsePrice(value: string): number {
  const n = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Groups orders' line items by product, preparation and size, the way the buying list shows them. */
export function buildBuyingRows(orders: WooOrder[]): BuyingRow[] {
  const rows = new Map<string, BuyingRow>();

  for (const order of orders) {
    for (const line of order.line_items) {
      const preparation = lineMeta(line, "Preparation").trim();
      const specification = lineSpecification(line).trim();
      const key = [line.name.trim().toLowerCase(), preparation.toLowerCase(), specification.toLowerCase()].join("|");
      const row = rows.get(key) ?? {
        key,
        product: line.name,
        preparation,
        specification,
        quantity: 0,
        estimatedKg: 0,
        weightLines: 0,
        value: 0,
        orders: new Set<string>(),
      };

      row.quantity += Number(line.quantity) || 0;
      row.value += parsePrice(String(line.total));
      row.orders.add(order.number);

      const weight = parseWeightKg(lineMeta(line, "Weight (estimated)"));
      if (weight !== null) {
        row.estimatedKg += weight * (Number(line.quantity) || 0);
        row.weightLines += 1;
      }

      rows.set(key, row);
    }
  }

  return [...rows.values()].sort((a, b) =>
    a.product.localeCompare(b.product, "en-GB", { sensitivity: "base" }) ||
    a.preparation.localeCompare(b.preparation) ||
    a.specification.localeCompare(b.specification)
  );
}

/** Loads the Christmas buying list for a year, shared by the admin page and its PDF download. */
export async function loadChristmasBuyingList(year: number): Promise<ChristmasBuyingList> {
  const current = year === currentYear();
  let orders: WooOrder[] = [];
  let loadError: string | null = null;

  try {
    if (current) {
      const [processing, pendingCapture] = await Promise.all([listProcessingOrders(), listPendingCaptureOrders()]);
      orders = [...processing, ...pendingCapture].filter(isChristmas);
    } else {
      orders = (await listCompletedOrdersForYear(year)).filter(isChristmasCompleted);
    }
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load orders from WooCommerce.";
  }

  const rows = buildBuyingRows(orders);
  const totalUnits = rows.reduce((sum, row) => sum + row.quantity, 0);
  const totalEstimatedKg = rows.reduce((sum, row) => sum + row.estimatedKg, 0);
  const totalValue = rows.reduce((sum, row) => sum + row.value, 0);

  return { year, current, rows, orderCount: orders.length, totalUnits, totalEstimatedKg, totalValue, loadError };
}
