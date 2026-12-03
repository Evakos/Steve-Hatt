import { dayNoteFor } from "./closing-note";
import { isTestOrderMode } from "@/lib/feature-flags";
import { getDayNotes, getOpeningDays } from "@/lib/site-settings";
import "server-only";
import { addMarketingContact } from "@/lib/marketing-list";
import { addResendContact } from "@/lib/resend-contacts";
import { createWooOrder } from "@/lib/woocommerce/orders";
import { findOrCreateCustomerByEmail, updateCustomer } from "@/lib/woocommerce/customers";
import type { WooOrder, WooOrderInput } from "@/lib/woocommerce/types";
import { repriceCheckoutRequest, type RepricedOrder } from "./reprice";
import type { CheckoutRequest } from "./schema";

/**
 * Creates the WooCommerce order for a Christmas pre-order once Cardstream has *verified* (not
 * authorised) the card - see VerifyCardResult in src/lib/cardstream/types.ts. No hold is placed
 * and no 7-day authorisation clock starts here: Christmas pre-orders can be placed from 1st
 * November for delivery on 23rd/24th December, far longer than an authorisation would survive.
 *
 * The order is created as WooCommerce's "pending" status - its own built-in "order received, no
 * payment yet" meaning, which is exactly true here - with the reusable merchant card token
 * stashed in meta. src/app/api/cron/reauthorise-preorders/route.ts spends that token a few days
 * before the delivery slot to place the real hold (status -> "on-hold", same as a normal order's
 * create-order-from-payment.ts outcome), at which point it joins the ordinary /admin/orders
 * capture queue with no special handling needed.
 *
 * Deliberately a separate function rather than sharing create-order-from-payment.ts with
 * branching - the status, payment meta, and what's known at creation time (a card token instead
 * of a transaction id and authorised amount) differ throughout.
 */
export async function createPreOrderFromVerification(
  checkout: CheckoutRequest,
  cardToken: string,
  orderRef: string,
  sessionCustomerId?: number | null,
  deposit?: { amount: number; transactionId: string }
): Promise<{ order: WooOrder; repriced: RepricedOrder }> {
  const repriced = await repriceCheckoutRequest(checkout);
  const { customer, fulfilment } = checkout;
  // A note staff attached to this date in the admin, such as an early closing time.
  const dayNote = dayNoteFor(fulfilment.slot.date, await getDayNotes(), await getOpeningDays());
  const testOrder = await isTestOrderMode();

  const billing = {
    first_name: customer.firstName,
    last_name: customer.lastName,
    email: customer.email,
    phone: customer.phone,
    address_1: customer.address?.line1,
    address_2: customer.address?.line2,
    city: customer.address?.city,
    postcode: customer.address?.postcode ?? fulfilment.postcode,
    country: "GB",
  };

  // Same customer-association logic as create-order-from-payment.ts - see its comments for why
  // this doesn't sign the browser in, why updateCustomer keeps the saved profile current, and why
  // findOrCreateCustomerByEmail can return undefined (email already belongs to a non-customer
  // WordPress user) in which case this just proceeds as a guest order.
  const customerId = sessionCustomerId ?? (await findOrCreateCustomerByEmail(customer.email))?.id;
  if (customerId) {
    await updateCustomer(customerId, {
      email: customer.email,
      first_name: customer.firstName,
      last_name: customer.lastName,
      billing,
    });
  }

  const orderInput: WooOrderInput = {
    status: "pending",
    set_paid: false,
    payment_method: "cardstream",
    payment_method_title: deposit
      ? "Card (Cardstream/Pay360) - deposit paid, balance authorised before collection"
      : "Card (Cardstream/Pay360) - verified, auto-authorisation pending",
    customer_id: customerId,
    billing,
    shipping: fulfilment.type === "delivery" ? billing : undefined,
    line_items: repriced.lineItems.map((item) => ({
      product_id: item.wooProductId,
      variation_id: item.wooVariationId,
      quantity: item.quantity,
      // Without an explicit price WooCommerce charges the product's base (per-kg) price x qty,
      // ignoring the weight - e.g. 8 x Cod @0.2kg became 8 x £38.90/kg instead of 8 x £7.78.
      price: item.unitPrice.toFixed(2),
      subtotal: item.lineTotal.toFixed(2),
      total: item.lineTotal.toFixed(2),
      meta_data: [
        { key: "Preparation", value: item.preparation },
        ...(item.weight > 0 ? [{ key: "Weight (estimated)", value: `${item.weight}kg` }] : []),
        // See create-order-from-payment.ts - same reasoning, this is the rate re-authorise-preorders
        // priced the order at, so staff still see it applied when they capture after the real weigh-in.
        { key: "Unit price applied", value: `£${item.unitPrice.toFixed(2)}${fulfilment.slot.isChristmas ? " (Christmas)" : ""}` },
      ],
    })),
    shipping_lines:
      fulfilment.type === "delivery"
        ? [{ method_id: "flat_rate", method_title: "Local delivery", total: repriced.deliveryFee.toFixed(2) }]
        : undefined,
    ...(testOrder ? { customer_note: "TEST ORDER: placed while test mode was on. Do not prepare or fulfil." } : {}),
    meta_data: [
      { key: "_checkout_order_ref", value: orderRef },
      ...(testOrder ? [{ key: "TEST ORDER", value: "Yes. Placed while test mode was on, do not fulfil." }, { key: "_test_order", value: "yes" }] : []),
      { key: "_checkout_slot_label", value: fulfilment.slot.label },
      // ISO date string - lets the cron job compute "days until delivery" per order instead of
      // hardcoding the 23rd/24th, so it generalises to whatever slot dates the storefront offers.
      { key: "_checkout_slot_date", value: fulfilment.slot.date },
      ...(dayNote ? [{ key: "Closing time", value: dayNote }] : []),
      { key: "_checkout_is_christmas", value: String(fulfilment.slot.isChristmas) },
      { key: "_checkout_fulfilment_type", value: fulfilment.type },
      { key: "_marketing_opt_in", value: checkout.marketingOptIn ? "yes" : "no" },
      { key: "_cardstream_card_token", value: cardToken },
      { key: "_cardstream_estimated_amount", value: repriced.total.toFixed(2) },
      { key: "_cardstream_preauth_status", value: "awaiting_scheduled_auth" },
      // Deposit model (Carole's flow): a lump sum was captured at checkout, so the cron only
      // re-authorises the outstanding balance and the capture route only settles that balance.
      ...(deposit
        ? [
            { key: "_payment_plan", value: "deposit" },
            { key: "_cardstream_deposit_amount", value: deposit.amount.toFixed(2) },
            { key: "_cardstream_deposit_transaction_id", value: deposit.transactionId },
            { key: "_cardstream_deposit_capture_status", value: "captured" },
            { key: "_cardstream_balance_amount", value: (repriced.total - deposit.amount).toFixed(2) },
          ]
        : []),
    ],
  };

  const order = await createWooOrder(orderInput);
  if (checkout.marketingOptIn) {
    await addMarketingContact(customer.email, "checkout").catch(() => {});
    await addResendContact(customer.email, { firstName: customer.firstName, lastName: customer.lastName }).catch(() => {});
  }
  return { order, repriced };
}
