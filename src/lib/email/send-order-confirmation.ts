import "server-only";
import { sendEmail, sendOrderEmail } from "./send";
import { buildPackingSlipPdf } from "./packing-slip";
import type { RepricedOrder } from "@/lib/checkout/reprice";
import type { DeliveryDetails } from "@/lib/checkout/delivery-address";
import { dayNoteFor, hoursLineFor } from "@/lib/checkout/closing-note";
import { getClosingLabel, getReopenLabel } from "@/lib/feature-flags";
import { getDayNotes, getNotificationEmails, getOpeningDays } from "@/lib/site-settings";
import { COLORS, SITE_URL, emailOrderBadges, emailShell, emailHeading, emailNotice, emailAlert, emailButton, emailLineItemsTable } from "./layout";


const FROM_ADDRESS = "orders@stevehattfishmongers.co.uk";


export interface OrderConfirmationInput {
  to: string;
  customerName: string;
  orderNumber: string;
  repriced: RepricedOrder;
  slotLabel: string;
  /** The booked date (ISO), used for the Christmas Eve closing-time note. */
  slotDate?: string;
  fulfilmentType: "delivery" | "collection";
  /** Set when a deposit was captured at checkout (Christmas deposit model) - the confirmation then
   * says "deposit paid now, balance to settle on collection" instead of "you haven't been charged yet". */
  depositAmount?: number;
  /** Set when the full amount was taken immediately at checkout (Christmas full-upfront model) -
   * the confirmation says "paid in full" and skips any balance/estimate language. */
  paidInFull?: boolean;
}

/**
 * Sends the order confirmation. The amount shown here is the *estimated* total (an
 * authorisation hold, not a charge) - fish is priced by weight, so the wording is deliberately
 * "estimated total" / "final amount confirmed once weighed", not "amount charged". Failures are
 * swallowed by the caller (see checkout route) - a lost confirmation email shouldn't fail an
 * otherwise-successful order.
 */
export async function sendOrderConfirmation(input: OrderConfirmationInput) {
  const { to, customerName, orderNumber, repriced, slotLabel, slotDate, fulfilmentType, depositAmount, paidInFull } = input;
  const openingDays = await getOpeningDays();
  const closingNote = dayNoteFor(slotDate, await getDayNotes(), openingDays);
  const hoursLine = hoursLineFor(slotDate, openingDays);
  const closingLabel = await getClosingLabel();
  const reopenLabel = await getReopenLabel();
  const isPaidInFull = paidInFull === true;
  const deposit = depositAmount ?? 0;
  const hasDeposit = !isPaidInFull && deposit > 0;
  const balance = hasDeposit ? repriced.total - deposit : repriced.total;

  const totalsTable = isPaidInFull
    ? `
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;">
      <tr><td style="padding:4px 0;color:${COLORS.textLight};">Subtotal</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.subtotal.toFixed(2)}</td></tr>
      ${fulfilmentType === "delivery" ? `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Delivery</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.deliveryFee.toFixed(2)}</td></tr>` : ""}
      <tr><td style="padding:8px 0 0;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">Total paid by card</td><td style="padding:8px 0 0;text-align:right;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">&pound;${repriced.total.toFixed(2)}</td></tr>
    </table>
  `
    : hasDeposit
    ? `
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;">
      <tr><td style="padding:4px 0;color:${COLORS.textLight};">Estimated total</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.total.toFixed(2)}</td></tr>
      <tr><td style="padding:8px 0 0;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">Deposit paid now</td><td style="padding:8px 0 0;text-align:right;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">&pound;${deposit.toFixed(2)}</td></tr>
      <tr><td style="padding:4px 0;color:${COLORS.textLight};">Balance to settle on collection (estimated)</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${balance.toFixed(2)}</td></tr>
    </table>
  `
    : `
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;">
      <tr><td style="padding:4px 0;color:${COLORS.textLight};">Estimated subtotal</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.subtotal.toFixed(2)}</td></tr>
      ${fulfilmentType === "delivery" ? `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Delivery</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.deliveryFee.toFixed(2)}</td></tr>` : ""}
      <tr><td style="padding:8px 0 0;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">Estimated total (not yet charged)</td><td style="padding:8px 0 0;text-align:right;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">&pound;${repriced.total.toFixed(2)}</td></tr>
    </table>
  `;

  const html = await emailShell(`
    ${emailHeading(isPaidInFull ? `Order #${orderNumber} confirmed` : `Order #${orderNumber} received`)}
    ${emailOrderBadges({ fulfilmentType, isChristmas: repriced.isChristmas })}
    <p>Hi ${customerName}, thanks for your order from Steve Hatt Fishmongers.</p>
    ${emailNotice(
      isPaidInFull
        ? `<strong>&#10003; Paid by card: thank you, your payment of £${repriced.total.toFixed(2)} has been received.</strong> There is nothing more to pay. We'll be in touch if anything changes once your order is prepared.`
        : hasDeposit
        ? `<strong>Your £${deposit.toFixed(2)} deposit has been paid.</strong> The remaining balance
        (estimated £${balance.toFixed(2)}) will be confirmed and settled on collection, once your order has
        been weighed and prepared.`
        : `<strong>You haven't been charged yet.</strong> Since fish is priced by weight, we'll confirm the exact
        final amount once your order is prepared, then take payment for that confirmed amount only.`
    )}
    ${emailLineItemsTable(repriced.lineItems)}
    ${totalsTable}
    <p style="margin-top:20px;font-size:15px;"><strong>${fulfilmentType === "delivery" ? "Delivery" : "Collection"}:</strong> ${slotLabel}</p>
    ${closingNote ? `<p style="margin:8px 0 0;font-size:15px;font-weight:700;color:${COLORS.navy};">${closingNote}</p>` : ""}
    ${
      repriced.isChristmas
        ? emailNotice(
            `<strong>Christmas closing times.</strong> Please ${fulfilmentType === "delivery" ? "be available for delivery" : "collect your order"} within the time shown above.${hoursLine ? ` ${hoursLine}` : ""}${closingLabel ? ` Online ordering is closed from ${closingLabel}${reopenLabel ? ` until ${reopenLabel}` : ""}.` : ""}`
          )
        : ""
    }
  `);

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: isPaidInFull ? `Order #${orderNumber} confirmed, £${repriced.total.toFixed(2)} paid` : `Order #${orderNumber} received, estimated total £${repriced.total.toFixed(2)}`,
      html,
    });
  } catch (err) {
    console.error("Failed to send order confirmation email", err);
  }
}

export interface CaptureConfirmationInput {
  to: string;
  customerName: string;
  orderNumber: string;
  capturedAmount: number;
  authorisedAmount: number;
  /** Set when a deposit was captured at checkout - shown as a separate "deposit already paid" line. */
  depositAmount?: number;
}

/**
 * Sent once staff confirm the final weighed price and capture payment (see
 * src/app/api/admin/capture/route.ts) - this is the email that actually says money moved,
 * distinct from sendOrderConfirmation's "you haven't been charged yet" wording at checkout time.
 * Same failure handling as sendOrderConfirmation: swallowed here, doesn't fail the capture.
 */
export async function sendCaptureConfirmation(input: CaptureConfirmationInput) {
  const { to, customerName, orderNumber, capturedAmount, authorisedAmount, depositAmount } = input;
  const deposit = depositAmount ?? 0;
  const hasDeposit = deposit > 0;
  const adjustedDown = capturedAmount < (hasDeposit ? deposit + authorisedAmount : authorisedAmount) - 0.001;

  const html = await emailShell(`
    ${emailHeading(`Order #${orderNumber} is now processing`)}
    <p>Hi ${customerName}, your order has been weighed and prepared, and your card has now been charged the
    confirmed final amount. We're getting it ready for you.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
      ${hasDeposit
        ? `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Deposit (paid at checkout)</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${deposit.toFixed(2)}</td></tr>`
        : `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Estimated amount (at checkout)</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${authorisedAmount.toFixed(2)}</td></tr>`}
      <tr><td style="padding:8px 0 0;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">Final amount charged</td><td style="padding:8px 0 0;text-align:right;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">&pound;${capturedAmount.toFixed(2)}</td></tr>
    </table>
    ${adjustedDown ? `<p style="font-size:13px;color:${COLORS.textLight};">The final weighed price came to less than the original estimate, so that's all you've been charged.</p>` : ""}
  `);

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `Order #${orderNumber} is processing, £${capturedAmount.toFixed(2)} charged`,
      html,
    });
  } catch (err) {
    console.error("Failed to send capture confirmation email", err);
  }
}

export interface OrderCompleteInput {
  to: string;
  customerName: string;
  orderNumber: string;
  fulfilmentType: "delivery" | "collection";
}

/**
 * Sent once staff mark the order complete (src/app/api/admin/complete/route.ts) - the third and
 * final stage after "order received" (checkout) and "processing" (capture): on-hold -> processing
 * -> completed, mirroring WooCommerce's own order status names. Same failure handling as the
 * other order emails: swallowed here, doesn't fail the "mark complete" action.
 */
export async function sendOrderCompleteEmail(input: OrderCompleteInput) {
  const { to, customerName, orderNumber, fulfilmentType } = input;
  const verb = fulfilmentType === "delivery" ? "delivered" : "collected";

  const html = await emailShell(`
    ${emailHeading(`Order #${orderNumber} complete`)}
    <p>Hi ${customerName}, your order has been ${verb}. Thanks for shopping with Steve Hatt Fishmongers, we hope
    you enjoy it.</p>
  `);

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `Order #${orderNumber} complete`,
      html,
    });
  } catch (err) {
    console.error("Failed to send order complete email", err);
  }
}

export interface AdminNewOrderNotificationInput extends Partial<DeliveryDetails> {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  repriced: RepricedOrder;
  slotLabel: string;
  /** The booked date (ISO), used for the Christmas Eve closing-time note. */
  slotDate?: string;
  fulfilmentType: "delivery" | "collection";
  /** Set when a deposit was captured at checkout - flags the order as deposit+balance rather than full-hold. */
  depositAmount?: number;
  /** Set when the full amount was taken immediately at checkout (Christmas full-upfront) - the alert
   * says "paid in full" and notes that no capture is needed. */
  paidInFull?: boolean;
  /** Defaults to the staff notification list - override only to send a copy elsewhere (e.g. a dummy/test send). */
  toOverride?: string | string[];
  /** Prepended to the subject, e.g. "DUMMY - " for sample sends. */
  subjectPrefix?: string;
}

/**
 * Notifies staff (every address in ADMIN_NOTIFICATION_EMAIL - a comma-separated list, see
 * .env.example) that a new order needs preparing. Fires alongside sendOrderConfirmation at
 * checkout time - see /api/checkout and /api/checkout/confirm. Same failure handling: swallowed,
 * doesn't fail the order.
 */
export async function sendAdminNewOrderNotification(input: AdminNewOrderNotificationInput) {
  const { orderNumber, customerName, customerEmail, repriced, slotLabel, slotDate, fulfilmentType, depositAmount, paidInFull, customerPhone, deliveryAddress, toOverride, subjectPrefix } = input;
  const closingNote = dayNoteFor(slotDate, await getDayNotes(), await getOpeningDays());
  const to = toOverride ?? (await getNotificationEmails());
  const isPaidInFull = paidInFull === true;
  const deposit = depositAmount ?? 0;
  const hasDeposit = !isPaidInFull && deposit > 0;
  const balance = hasDeposit ? repriced.total - deposit : repriced.total;

  const html = await emailShell(`
    ${emailHeading(`New order #${orderNumber} - needs preparing`)}
    ${emailOrderBadges({ fulfilmentType, isChristmas: repriced.isChristmas })}
    <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:${COLORS.navy};">${fulfilmentType === "delivery" ? "Delivery" : "Collection"}: ${slotLabel}</p>
    ${closingNote ? `<p style="margin:0 0 4px;font-size:15px;font-weight:700;color:${COLORS.lobster};">${closingNote}</p>` : ""}
    <p style="margin:0 0 4px;">${customerName} (${customerEmail})${customerPhone ? `, ${customerPhone}` : ""}</p>
    ${fulfilmentType === "delivery" && deliveryAddress
      ? `<div style="margin:12px 0 4px;padding:12px 14px;background:${COLORS.lobsterLight};border:1px solid ${COLORS.lobster}55;border-radius:5px;font-size:14px;color:${COLORS.navy};">
      <strong>Deliver to</strong><br />${[...deliveryAddress.lines, deliveryAddress.postcode].filter(Boolean).join("<br />")}
    </div>`
      : ""}
    ${emailLineItemsTable(repriced.lineItems)}
    <table style="width:100%;border-collapse:collapse;">
      ${fulfilmentType === "delivery"
        ? `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Subtotal</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.subtotal.toFixed(2)}</td></tr>
      <tr><td style="padding:4px 0;color:${COLORS.textLight};">Delivery</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${repriced.deliveryFee.toFixed(2)}</td></tr>`
        : ""}
      ${isPaidInFull
        ? `<tr><td style="padding:4px 0;font-weight:700;color:${COLORS.navy};">Paid by card at checkout</td><td style="padding:4px 0;text-align:right;font-weight:700;color:${COLORS.navy};">&pound;${repriced.total.toFixed(2)}</td></tr>`
        : `${hasDeposit ? `<tr><td style="padding:4px 0;color:${COLORS.textLight};">Deposit captured at checkout</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${deposit.toFixed(2)}</td></tr>` : ""}
      <tr><td style="padding:8px 0 0;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">${hasDeposit ? "Balance to capture on collection (estimate)" : "Estimated total (held, not yet charged)"}</td><td style="padding:8px 0 0;text-align:right;font-weight:700;color:${COLORS.navy};border-top:1px solid ${COLORS.border};">&pound;${(hasDeposit ? balance : repriced.total).toFixed(2)}</td></tr>`}
    </table>
    ${isPaidInFull
      ? `<div style="margin-top:16px;padding:12px 14px;background:${COLORS.oceanLight};border:1px solid ${COLORS.ocean};border-radius:5px;font-size:15px;font-weight:700;color:${COLORS.navy};">&#10003; PAID BY CARD, in full (&pound;${repriced.total.toFixed(2)}). Nothing to take from the customer.</div>`
      : `<p style="margin-top:16px;font-size:13px;color:${COLORS.textLight};">Once weighed and prepared, capture the final price on the orders page.</p>`}
    ${emailButton(`${SITE_URL}/admin/orders`, "Go to admin orders")}
  `, "staff");

  let packingSlip: Buffer | null = null;
  try {
    packingSlip = await buildPackingSlipPdf(input);
  } catch (err) {
    console.error("Failed to build packing slip PDF for admin notification", err);
  }

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `${subjectPrefix ?? ""}${
        isPaidInFull
          ? `New order #${orderNumber} - £${repriced.total.toFixed(2)} paid`
          : `New order #${orderNumber} - £${repriced.total.toFixed(2)} est.`
      }`,
      html,
      ...(packingSlip
        ? {
            attachments: [
              { filename: `packing-slip-order-${orderNumber}.pdf`, content: packingSlip.toString("base64"), contentType: "application/pdf" },
            ],
          }
        : {}),
    });
  } catch (err) {
    console.error("Failed to send admin new-order notification email", err);
  }
}

export interface PreOrderAuthFailedInput {
  to: string;
  customerName: string;
  orderNumber: string;
}

/**
 * Sent when src/app/api/cron/reauthorise-preorders/route.ts tries to place the real hold on a
 * Christmas pre-order a few days before the delivery slot, and the card is declined (expired,
 * insufficient funds, etc.) - there's no customer present at that point to retry or complete a
 * 3DS challenge (see AuthoriseSaleWithTokenResult), so this is the recovery path. Deliberately
 * doesn't link to a self-service "update your card" page - that doesn't exist yet, this asks the
 * customer to contact the shop directly. Same failure handling as the other order emails.
 */
export async function sendPreOrderAuthFailedEmail(input: PreOrderAuthFailedInput) {
  const { to, customerName, orderNumber } = input;

  const html = await emailShell(`
    ${emailHeading(`We couldn't confirm payment for order #${orderNumber}`)}
    <p>Hi ${customerName}, we tried to place a hold on your card ahead of preparing your Christmas order, but it
    wasn't accepted. This can happen if a card has expired or changed since you ordered.</p>
    ${emailAlert(
      `Please <strong>contact us as soon as possible</strong> so we can take payment another way, your order
      can't be prepared until this is sorted.`
    )}
  `);

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `Action needed: payment for order #${orderNumber}`,
      html,
    });
  } catch (err) {
    console.error("Failed to send pre-order auth-failed email", err);
  }
}

export interface AdminPreOrderAuthFailedInput {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  reason: string;
}

/** Staff-side counterpart to sendPreOrderAuthFailedEmail - flags the order for follow-up, since
 * it won't move into the normal /admin/orders capture queue until payment is resolved. */
export async function sendAdminPreOrderAuthFailedAlert(input: AdminPreOrderAuthFailedInput) {
  const { orderNumber, customerName, customerEmail, reason } = input;
  const to = await getNotificationEmails();

  const html = await emailShell(`
    ${emailHeading(`Pre-order #${orderNumber} needs attention`)}
    <p>Scheduled re-authorisation failed for ${customerName} (${customerEmail}): ${reason}</p>
    <p style="font-size:13px;color:${COLORS.textLight};">The customer has been asked to get in touch. This order
    won't appear in the normal capture queue until payment is resolved.</p>
  `, "staff");

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `Action needed: pre-order #${orderNumber} payment failed`,
      html,
    });
  } catch (err) {
    console.error("Failed to send admin pre-order auth-failed alert", err);
  }
}

export interface ExpiringAuthAlertInput {
  orders: { number: string; customerName: string; daysSinceAuth: number; total: string }[];
}

/**
 * Sent by the daily /api/cron/expiring-auths job when on-hold orders (authorised but not yet
 * captured) are at or past day 5 of the 7-day hold window - staff get one summary email rather than
 * watching the orders page for the amber/red warnings. A nudge only: normal orders don't retain a
 * card token to silently re-authorise (only Christmas pre-orders do, via verifyCard - see the
 * reauthorise-preorders cron), so this asks the team to capture in time.
 */
export async function sendExpiringAuthAlert(input: ExpiringAuthAlertInput) {
  const { orders } = input;
  const to = await getNotificationEmails();

  const rows = orders
    .map(
      (o) =>
        `<tr><td style="padding:4px 0;color:${COLORS.text};">#${o.number} - ${o.customerName}</td><td style="padding:4px 0;text-align:right;color:${COLORS.text};">&pound;${o.total}</td><td style="padding:4px 0;text-align:right;color:${o.daysSinceAuth >= 7 ? COLORS.textLight : COLORS.navy};">${o.daysSinceAuth} day${o.daysSinceAuth === 1 ? "" : "s"} old</td></tr>`
    )
    .join("");

  const html = await emailShell(`
    ${emailHeading(`${orders.length} authorised order${orders.length === 1 ? "" : "s"} with expiring holds`)}
    ${emailAlert(
      `Pay360 holds expire 7 days after they're placed, after which payment can't be taken. Capture these on the orders page before that happens.`
    )}
    <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;">
      ${rows}
    </table>
    ${emailButton(`${SITE_URL}/admin/orders`, "Go to admin orders")}
  `, "staff");

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `Action needed: ${orders.length} order${orders.length === 1 ? "" : "s"} with expiring holds`,
      html,
    });
  } catch (err) {
    console.error("Failed to send expiring-auth alert email", err);
  }
}

export interface AdminRefundNotificationInput {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  refundedBy: string;
  toOverride?: string | string[];
  subjectPrefix?: string;
}

export interface RefundEmailInput {
  to: string;
  customerName: string;
  orderNumber: string;
  amount: number;
}

/** Notifies staff that a refund has been issued from the admin, after the refund succeeds. */
export async function sendAdminRefundNotification(input: AdminRefundNotificationInput) {
  const { orderNumber, customerName, customerEmail, amount, refundedBy, toOverride, subjectPrefix } = input;
  const to = toOverride ?? (await getNotificationEmails());
  const html = await emailShell(`
    ${emailHeading(`Refund issued for order #${orderNumber}`)}
    <p style="margin:0 0 12px;"><strong>&pound;${amount.toFixed(2)}</strong> has been refunded to ${customerName} (${customerEmail}).</p>
    <p style="margin:0 0 12px;">Refund processed by ${refundedBy}.</p>
    ${emailButton(`${SITE_URL}/admin/orders?tab=completed`, "View completed orders")}
  `, "staff");

  try {
    await sendOrderEmail({
      from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
      to,
      subject: `${subjectPrefix ?? ""}Refund issued for order #${orderNumber}`,
      html,
    });
  } catch (err) {
    console.error("Failed to send admin refund notification email", err);
  }
}

/** Confirms to the customer that a refund has been issued (sent after an in-app refund succeeds). */
export async function sendRefundEmail(input: RefundEmailInput): Promise<void> {
  const { to, customerName, orderNumber, amount } = input;
  const html = await emailShell(`
    ${emailHeading(`Order #${orderNumber} refunded`)}
    <p>Hi ${customerName}, we've refunded <strong>&pound;${amount.toFixed(2)}</strong> for order #${orderNumber}.</p>
    <p>The refund goes back to your original payment card and usually appears within 3 to 5 working days.</p>
    ${emailNotice(`If you have any questions about this refund, please call the shop on 020 7226 3963 and quote order #${orderNumber}.`)}
  `);
  await sendEmail({
    from: `Steve Hatt Fishmongers <${FROM_ADDRESS}>`,
    to,
    subject: `Order #${orderNumber} refunded`,
    html,
  });
}
