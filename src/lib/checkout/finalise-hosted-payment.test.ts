import { describe, it, expect, vi, beforeEach } from "vitest";
import type { WooOrder } from "@/lib/woocommerce/types";

const woo = vi.hoisted(() => ({ getWooOrder: vi.fn(), updateWooOrder: vi.fn() }));
vi.mock("@/lib/woocommerce/orders", () => woo);

vi.mock("@/lib/cardstream/client", () => ({ getCardstreamClient: vi.fn() }));

const emails = vi.hoisted(() => ({ sendOrderConfirmation: vi.fn(), sendAdminNewOrderNotification: vi.fn() }));
vi.mock("@/lib/email/send-order-confirmation", () => emails);

const repriced = vi.hoisted(() => ({
  lineItems: [{ wooProductId: 1, productName: "Cod", quantity: 1, weight: 0, preparation: "Filleted", unitPrice: 42, lineTotal: 42 }],
  subtotal: 42,
  deliveryFee: 0,
  total: 42,
  isChristmas: true,
}));
vi.mock("@/lib/checkout/reprice", () => ({ repriceCheckoutRequest: vi.fn().mockResolvedValue(repriced) }));

import { settleAwaitingOrder } from "./finalise-hosted-payment";

const checkout = {
  items: [{ wooProductId: 1, quantity: 1, weight: 0, preparation: "Filleted", productName: "Cod" }],
  fulfilment: { type: "collection", slot: { date: "2026-12-22T12:00:00.000Z", label: "Tue 22 December", isChristmas: true } },
  customer: { email: "jo@example.test", firstName: "Jo", lastName: "Bloggs", phone: "07700900123" },
  payment: { token: "hosted" },
};

function pendingOrder(): WooOrder {
  return {
    id: 3006,
    number: "3006",
    status: "pending",
    total: "42.00",
    date_created: "2026-12-16T23:00:00",
    billing: { first_name: "Jo", last_name: "Bloggs", email: "jo@example.test" },
    line_items: [],
    meta_data: [
      { key: "_checkout_order_ref", value: "ref-1" },
      { key: "_checkout_awaiting_payment", value: "yes" },
      { key: "_checkout_request", value: JSON.stringify(checkout) },
      { key: "_cardstream_authorised_amount", value: "42.00" },
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  emails.sendOrderConfirmation.mockResolvedValue(undefined);
  emails.sendAdminNewOrderNotification.mockResolvedValue(undefined);
});

describe("settleAwaitingOrder", () => {
  it("uses the shop order number assigned when the order is paid, not the pre-payment web id", async () => {
    const pending = pendingOrder();
    woo.updateWooOrder.mockResolvedValue({ ...pending, status: "processing", number: "425" });

    const result = await settleAwaitingOrder(pending, 42, { status: "paid", transactionId: "tx-1", amount: 42 });

    expect(result).toEqual({ status: "paid", orderId: 3006, orderNumber: "425", estimatedTotal: 42 });
    expect(emails.sendOrderConfirmation).toHaveBeenCalledWith(expect.objectContaining({ orderNumber: "425" }));
    expect(emails.sendAdminNewOrderNotification).toHaveBeenCalledWith(expect.objectContaining({ orderNumber: "425" }));
  });

  it("reads the paid order back when the update response still carries the web id", async () => {
    const pending = pendingOrder();
    woo.updateWooOrder.mockResolvedValue({ ...pending, status: "processing" });
    woo.getWooOrder.mockResolvedValue({ ...pending, status: "processing", number: "425" });

    const result = await settleAwaitingOrder(pending, 42, { status: "paid", transactionId: "tx-2", amount: 42 });

    expect(woo.getWooOrder).toHaveBeenCalledWith(3006);
    expect(result).toEqual({ status: "paid", orderId: 3006, orderNumber: "425", estimatedTotal: 42 });
    expect(emails.sendOrderConfirmation).toHaveBeenCalledWith(expect.objectContaining({ orderNumber: "425" }));
  });
});
