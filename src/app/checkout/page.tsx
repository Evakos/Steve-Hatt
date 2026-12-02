"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Truck,
  Store,
  Check,
  Gift,
  Snowflake,
  CreditCard,
  ChevronLeft,
  MapPin,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { useCart, orderUnitPrice } from "@/lib/cart-context";
import OrderTypeConfirm from "@/components/order-type-confirm";
import { dayNoteFor, type DateNote } from "@/lib/checkout/closing-note";
import {
  normalisePostcode,
  extractOutcode,
  isInDeliveryZone,
} from "@/lib/delivery-zones";
import Header from "@/components/header";
import AnnouncementBanner from "@/components/announcement-banner";
import { ordersClosedReason } from "@/lib/ordering-window";
import { SLOT_WINDOWS, getAvailableDates, isDateBookableWithoutWindow, isSlotDisabled, slotDateKey, toSlotInstant } from "@/lib/slots";
import { closedDateKeys, collectionTimeFor, type OpeningDay } from "@/lib/opening-hours";
import ContactAddressForm, { EMPTY_CONTACT_ADDRESS, type ContactAddressValue } from "@/components/checkout/contact-address-form";
import PaymentPanel from "@/components/checkout/payment-panel";
import SandboxNotice from "@/components/checkout/sandbox-notice";
import { deliveryMinimumMessage, deliveryShortfall } from "@/lib/checkout/delivery-minimum";
import { readyToPay } from "@/components/checkout/hosted-payment-frame";
import ThreeDSChallenge from "@/components/checkout/three-ds-challenge";
import ThreeDSRedirect from "@/components/checkout/three-ds-redirect";
import { isBankRedirect } from "@/lib/checkout/three-ds-redirect";
import type { CardDetails } from "@/lib/cardlock/tokenise";
import { useCheckoutSubmit } from "@/components/checkout/use-checkout-submit";
import { isChristmasFulfilmentDate, hasUpcomingChristmasDates } from "@/lib/christmas-dates";
import { lastDaySentence, christmasFulfilmentPhrase, christmasRangeLabel } from "@/lib/christmas-fulfilment";
import type { CheckoutRequest } from "@/lib/checkout/schema";

type SlotType = "delivery" | "collection";
type Step = "delivery" | "address" | "payment";

const STEPS: { id: Step; label: string }[] = [
  { id: "delivery", label: "Delivery" },
  { id: "address", label: "Address" },
  { id: "payment", label: "Payment" },
];

// Where the delivery choices and contact details are kept while the customer leaves to add more to
// the basket, so coming back to the checkout doesn't wipe their postcode and what they typed.
// Per browser tab, and cleared once the order is placed.
const CHECKOUT_PROGRESS_KEY = "steve-hatt-checkout-progress";

interface Slot {
  date: Date;
  label: string;
  type: SlotType;
  isChristmas: boolean;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
  });
}

export default function CheckoutPage() {
  // The standard/Christmas choice lives in the cart, so the basket and checkout always agree.
  const { items, clearCart, orderType, setOrderType } = useCart();
  const { state: submitState, submit, confirmThreeDS, reset: resetSubmit } = useCheckoutSubmit();

  // Snapshot the slot/christmas-ness at the moment of payment, so the confirmation screen can
  // still show them after clearCart() empties `items`.
  const [confirmedOrder, setConfirmedOrder] = useState<{ itemCount: number; slot: Slot; isChristmas: boolean } | null>(null);
  // The token that triggered the 3DS challenge - the confirm request resends the full checkout
  // payload (schema requires a non-empty payment.token), so this needs to be threaded through.
  const pendingTokenRef = useRef<string | null>(null);

  // Cart is cleared exactly once, right when payment succeeds - not during render (that would
  // update CartProvider's state while this component renders, which React disallows).
  useEffect(() => {
    if (submitState.phase === "authorised") {
      clearCart();
      try {
        sessionStorage.removeItem(CHECKOUT_PROGRESS_KEY);
      } catch {}
    }
  }, [submitState.phase, clearCart]);

  const [contact, setContact] = useState<ContactAddressValue>(EMPTY_CONTACT_ADDRESS);
  // Drives the "we'll save your details" notice below - only shown to guests, since a
  // signed-in customer already knows they have an account.
  const [isSignedIn, setIsSignedIn] = useState(false);

  // Prefill from a signed-in customer's saved details - silently does nothing for guests (401 is
  // the expected response, not an error worth surfacing) or if they've already started typing.
  useEffect(() => {
    fetch("/api/account/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((me: ContactAddressValue | null) => {
        if (!me) return;
        setIsSignedIn(true);
        setContact((prev) => (prev.email || prev.firstName ? prev : me));
      })
      .catch(() => {});
  }, []);

  const [step, setStep] = useState<Step>("delivery");

  // One order can only ever have one delivery slot, so it's either a normal next-day order or a
  // Christmas one, never both. That's asked as a *timing* question here rather than a "what kind
  // of shop is this" mode chosen while browsing - the different payment treatment (verify now vs
  // authorise now) falls out of how far away the date is, and isn't something a customer should
  // have to reason about upfront.
  const [christmasBlockedReason, setChristmasBlockedReason] = useState<string | null>(null);

  // Whether Christmas pre-ordering is being offered at all right now (site-wide admin toggle -
  // see /admin/products). Fetched client-side since this page needs to stay a client component.
  // Outside the pre-order season there's no choice to make, so the question is skipped entirely.
  // (The feature-flags endpoint also returns a premiumPercent - a dormant/experimental
  // percentage mechanism, not the live one, see reprice.ts - deliberately ignored here.)
  const [christmasShopActive, setChristmasShopActive] = useState(false);
  const [christmasUseDepositFlow, setChristmasUseDepositFlow] = useState(false);
  const [ordersClosed, setOrdersClosed] = useState(false);
  // Delivery/collection slots staff have switched off in /admin/slots - hidden from the picker.
  const [disabledSlots, setDisabledSlots] = useState<string[]>([]);
  const [lastOrderLabel, setLastOrderLabel] = useState<string | null>(null);
  const [reopenLabel, setReopenLabel] = useState<string | null>(null);
  const [closedTemplate, setClosedTemplate] = useState("");
  // Notes staff attached to dates (such as an early closing time), shown beside those dates.
  const [dayNotes, setDayNotes] = useState<DateNote[]>([]);
  // The shop's opening hours by date: closed days aren't offered, and each date shows its own collection hours.
  const [openingDays, setOpeningDays] = useState<OpeningDay[]>([]);
  // The Christmas days staff picked in the admin (YYYY-MM-DD).
  const [christmasDates, setChristmasDates] = useState<string[]>([]);
  // The master switch in /admin/slots. When off, no time slot is chosen or required.
  const [slotsEnabled, setSlotsEnabled] = useState(true);
  useEffect(() => {
    fetch("/api/feature-flags/christmas")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { active: boolean; useDepositFlow?: boolean; ordersClosed?: boolean; disabledSlots?: string[]; slotsEnabled?: boolean; lastOrderLabel?: string | null; reopenLabel?: string | null; closedMessage?: string; dayNotes?: DateNote[]; openingDays?: OpeningDay[]; christmasDates?: string[] } | null) => {
        setLastOrderLabel(data?.lastOrderLabel ?? null);
        setReopenLabel(data?.reopenLabel ?? null);
        setClosedTemplate(data?.closedMessage ?? "");
        setDayNotes(data?.dayNotes ?? []);
        setOpeningDays(data?.openingDays ?? []);
        setChristmasDates(data?.christmasDates ?? []);
        setOrdersClosed(data?.ordersClosed === true);
        setSlotsEnabled(data?.slotsEnabled !== false);
        setDisabledSlots(data?.disabledSlots ?? []);
        // Christmas is only offered while fulfilment dates are actually bookable (Dec 20-24
        // still ahead). If the switch is on those dates exist year-round, so the flow works
        // for testing/setup outside the November-December season too.
        // Christmas orders are always booked by date, whether or not everyday time slots are switched off.
        const active = (data?.active ?? false) && hasUpcomingChristmasDates(new Date(), data?.christmasDates ?? []);
        setChristmasShopActive(active);
        setChristmasUseDepositFlow(data?.useDepositFlow ?? false);
        if (!active) setOrderType("standard");
      })
      .catch(() => setOrderType("standard"));
  }, []);

  const isChristmasOrder = orderType === "christmas";
  // Delivery switched off on every Christmas day (Delivery slots page): Christmas orders are collection only.
  const christmasFulfilment = christmasFulfilmentPhrase(christmasDates, disabledSlots);
  const christmasCollectionOnly = isChristmasOrder && christmasDates.length > 0 && christmasFulfilment === "collection";
  // The price shown at checkout must match what actually gets authorised/verified server-side
  // (see repriceCheckoutRequest / computeUnitPriceForOrder) - each item's manual Christmas price
  // is applied here per-product, the same priority logic the server uses, never a blanket
  // percentage and never shown anywhere outside checkout.
  const displayUnitPrice = (item: (typeof items)[number]) => orderUnitPrice(item, isChristmasOrder);
  const displayEstimatedTotal =
    Math.round(items.reduce((sum, item) => sum + displayUnitPrice(item) * item.quantity, 0) * 100) / 100;

  // The standard/Christmas choice waiting for the customer to confirm it.
  const [pendingOrderType, setPendingOrderType] = useState<"standard" | "christmas" | null>(null);

  function chooseOrderType(next: "standard" | "christmas") {
    if (next === "christmas") {
      const ineligible = items.filter((item) => item.product.excludedFromChristmas);
      if (ineligible.length > 0) {
        setChristmasBlockedReason(
          `${ineligible.map((item) => item.product.name).join(", ")} ${ineligible.length === 1 ? "isn't" : "aren't"} available for Christmas delivery, please remove ${ineligible.length === 1 ? "it" : "them"} to order for Christmas.`
        );
        return;
      }
    }
    setChristmasBlockedReason(null);
    if (next === orderType) return;
    // Choosing Christmas changes prices and days, so it is confirmed first. Going back to a standard order is not.
    if (next === "christmas") {
      setPendingOrderType(next);
      return;
    }
    applyOrderType(next);
  }

  function applyOrderType(next: "standard" | "christmas") {
    setOrderType(next);
    setSlotType(null);
    setSelectedSlot(null);
  }

  // Delivery method
  const [slotType, setSlotType] = useState<SlotType | null>(null);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // Postcode (delivery only)
  const [postcode, setPostcode] = useState("");
  const [postcodeStatus, setPostcodeStatus] = useState<
    "idle" | "valid" | "out-of-zone" | "invalid"
  >("idle");

  // Slot
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);

  // Remember the order type, postcode check, delivery or collection choice and contact details when the
  // customer leaves (for example to add more to reach the delivery minimum) and comes back. The slot
  // itself isn't kept: they pick it again from the current availability.
  const [progressRestored, setProgressRestored] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CHECKOUT_PROGRESS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          orderType?: unknown;
          postcode?: unknown;
          postcodeStatus?: unknown;
          slotType?: unknown;
          contact?: unknown;
        };
        if (typeof saved.postcode === "string") setPostcode(saved.postcode);
        if (saved.postcodeStatus === "valid" || saved.postcodeStatus === "out-of-zone") setPostcodeStatus(saved.postcodeStatus);
        if (saved.slotType === "delivery" || saved.slotType === "collection") setSlotType(saved.slotType);
        if (saved.contact && typeof saved.contact === "object") setContact(saved.contact as ContactAddressValue);
      }
    } catch {}
    setProgressRestored(true);
  }, []);
  useEffect(() => {
    if (!progressRestored || submitState.phase === "authorised") return;
    try {
      sessionStorage.setItem(
        CHECKOUT_PROGRESS_KEY,
        JSON.stringify({ orderType, postcode, postcodeStatus, slotType, contact })
      );
    } catch {}
  }, [progressRestored, submitState.phase, orderType, postcode, postcodeStatus, slotType, contact]);

  function handlePostcodeCheck() {
    const normalised = normalisePostcode(postcode);
    const outcode = extractOutcode(normalised);
    if (!outcode || normalised.length < 5) {
      setPostcodeStatus("invalid");
      return;
    }
    const inZone = isInDeliveryZone(postcode);
    setPostcodeStatus(inZone ? "valid" : "out-of-zone");
    setSelectedSlot(null);
    if (!inZone) {
      setSlotType("collection");
    } else {
      setSlotType(christmasCollectionOnly ? "collection" : null);
    }
  }

  // Switching to a Christmas order, or restoring one, can leave delivery selected: move it to collection.
  useEffect(() => {
    if (christmasCollectionOnly && slotType !== "collection") {
      setSlotType("collection");
      setSelectedSlot(null);
    }
  }, [christmasCollectionOnly, slotType]);

  // Collection-only Christmas orders need no postcode check and no delivery choice.
  const postcodeChecked = christmasCollectionOnly || postcodeStatus === "valid" || postcodeStatus === "out-of-zone";
  const showSlots = !!slotType && postcodeChecked;

  const slots = useMemo(() => {
    if (!slotType || !orderType) return [];
    const dates = getAvailableDates(undefined, undefined, christmasDates, closedDateKeys(openingDays));
    const result: Slot[] = [];

    dates.forEach((date) => {
      const christmas = isChristmasFulfilmentDate(date, christmasDates);
      if (orderType === "christmas" && !christmas) return;
      if (orderType === "standard" && christmas) return;

      // With time windows switched off in /admin/slots, each date is one choice with no morning or afternoon.
      if (!slotsEnabled) {
        if (isDateBookableWithoutWindow(disabledSlots, toSlotInstant(date), slotType)) {
          result.push({ date, label: formatDate(date), type: slotType, isChristmas: christmas });
        }
        return;
      }

      // Each date offers the windows in SLOT_WINDOWS for this slot type, minus any staff have
      // switched off (/admin/slots).
      SLOT_WINDOWS.filter((w) => w.type === slotType && !isSlotDisabled(disabledSlots, toSlotInstant(date), w.id)).forEach((w) => {
        // Collection shows that day's real hours when the opening hours set them, else the usual window.
        const time = w.type === "collection" ? collectionTimeFor(slotDateKey(toSlotInstant(date)), openingDays) ?? w.time : w.time;
        result.push({ date, label: `${formatDate(date)} · ${w.name} (${time})`, type: w.type, isChristmas: christmas });
      });
    });
    return result;
  }, [slotType, orderType, disabledSlots, christmasDates, slotsEnabled, openingDays]);

  // Guard rail: a delivery order has to reach the minimum before it can go to payment. It only applies
  // once delivery is the chosen option, so collection orders are never held up by it.
  const shortfall = deliveryShortfall(displayEstimatedTotal, slotType ?? "collection");
  const canProceedToPayment = !!selectedSlot && shortfall === 0;
  const summarySlot: { type: SlotType; label: string } | null = selectedSlot;
  // The address step is done once the contact details (and, for delivery, the address) are complete.
  const detailsComplete = readyToPay(buildCheckoutRequest());
  const deliveryCost = slotType === "delivery" ? 5 : 0;

  function buildCheckoutRequest(): CheckoutRequest | null {
    if (!selectedSlot || !slotType) return null;
    return {
      items: items.map((item) => ({
        wooProductId: item.product.wooId,
        wooVariationId: item.wooVariationId,
        quantity: item.quantity,
        weight: item.weight,
        preparation: item.preparation,
        productName: item.product.name,
      })),
      fulfilment: {
        type: slotType,
        slot: { date: toSlotInstant(selectedSlot.date).toISOString(), label: selectedSlot.label, isChristmas: selectedSlot.isChristmas },
        postcode: slotType === "delivery" ? postcode : undefined,
      },
      customer: {
        email: contact.email,
        firstName: contact.firstName,
        lastName: contact.lastName,
        phone: contact.phone,
        address:
          slotType === "delivery"
            ? {
                line1: contact.address.line1,
                line2: contact.address.line2 || undefined,
                city: contact.address.city,
                postcode: contact.address.postcode,
              }
            : undefined,
      },
      payment: { token: "" }, // filled in by the caller once PaymentPanel returns a token
    };
  }

  function handleToken(token: string, card?: CardDetails) {
    if (!selectedSlot) return;
    const request = buildCheckoutRequest();
    if (!request) return;
    pendingTokenRef.current = token;
    setConfirmedOrder({ itemCount: items.length, slot: selectedSlot, isChristmas: isChristmasOrder });
    submit({ ...request, payment: { token, ...(card ? { card } : {}) } });
  }

  function handleThreeDSComplete(threeDSResponse: unknown) {
    const request = buildCheckoutRequest();
    if (!request || !pendingTokenRef.current) return;
    confirmThreeDS({ ...request, payment: { token: pendingTokenRef.current } }, threeDSResponse);
  }

  // Christmas break: online ordering is closed (after 17th December until the new year). Checked
  // before the empty-cart view so anyone landing here sees why, not "basket is empty". The order
  // API refuses too, so a stale tab can't sneak an order through.
  if (ordersClosed && submitState.phase !== "authorised" && !confirmedOrder) {
    return (
      <main className="flex flex-1 flex-col">
        <AnnouncementBanner />
        <Header />
        <section className="flex-1 bg-cream">
          <div className="mx-auto max-w-xl px-6 py-20 text-center">
            <h1 className="font-serif text-3xl font-bold text-navy">Online ordering is closed</h1>
            <p className="mt-4 text-sm leading-relaxed text-text-light">{ordersClosedReason(reopenLabel, closedTemplate)}</p>
            <Link
              href="/contact"
              className="mt-6 inline-block bg-lobster px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-lobster/90"
              style={{ borderRadius: "6px" }}
            >
              Contact the shop
            </Link>
          </div>
        </section>
        <footer className="mt-auto border-t border-border bg-navy">
          <div className="mx-auto max-w-6xl px-6 py-10">
            <div className="flex items-center justify-between">
              <Image src="/logo-alt.svg" alt="Steve Hatt" width={120} height={50} className="h-8 w-auto" />
              <p className="text-xs text-white/40">&copy; {new Date().getFullYear()} Steve Hatt Fishmongers</p>
            </div>
          </div>
        </footer>
      </main>
    );
  }

  // Empty cart (not after a confirmed order)
  if (items.length === 0 && submitState.phase !== "authorised" && !confirmedOrder) {
    return (
      <main className="flex flex-1 flex-col">
        <AnnouncementBanner />
        <Header />
        <section className="flex-1 bg-cream">
          <div className="mx-auto max-w-6xl px-6 py-20 text-center">
            <h1 className="font-serif text-3xl font-bold text-navy">Checkout</h1>
            <p className="mt-4 text-sm text-text-light">Your basket is empty.</p>
            <Link
              href="/#shop"
              className="mt-6 inline-block bg-lobster px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-lobster/90"
              style={{ borderRadius: "6px" }}
            >
              Shop Today&apos;s Catch
            </Link>
          </div>
        </section>
        <footer className="mt-auto border-t border-border bg-navy">
          <div className="mx-auto max-w-6xl px-6 py-10">
            <div className="flex items-center justify-between">
              <Image src="/logo-alt.svg" alt="Steve Hatt" width={120} height={50} className="h-8 w-auto" />
              <p className="text-xs text-white/40">&copy; {new Date().getFullYear()} Steve Hatt Fishmongers</p>
            </div>
          </div>
        </footer>
      </main>
    );
  }

  // Confirmation
  if (submitState.phase === "authorised" && confirmedOrder) {
    return (
      <main className="flex flex-1 flex-col">
        <AnnouncementBanner />
        <Header />
        <section className="flex-1 bg-cream">
          <div className="mx-auto max-w-lg px-6 py-20 text-center">
            <div
              className={`mx-auto mb-6 flex h-16 w-16 items-center justify-center ${confirmedOrder.isChristmas ? "bg-[#e8f5ed]" : "bg-ocean-light"}`}
              style={{ borderRadius: "50%" }}
            >
              <Check className={`h-8 w-8 ${confirmedOrder.isChristmas ? "text-[#1a3a2a]" : "text-teal"}`} />
            </div>
            <h1 className="font-serif text-3xl font-bold text-navy">
              {confirmedOrder.isChristmas ? "Pre-Order Confirmed!" : "Order Confirmed!"}
            </h1>
            <p className="mt-2 text-xs text-text-light">Order #{submitState.orderNumber}</p>
            <p className="mt-3 text-sm text-text-light">
              {confirmedOrder.itemCount} item{confirmedOrder.itemCount > 1 ? "s" : ""} ·{" "}
              {confirmedOrder.slot.type === "delivery" ? "Delivery" : "Collection"} ·{" "}
              {submitState.paidInFull
                ? "Paid"
                : `£${submitState.estimatedTotal.toFixed(2)} (estimated)`}
            </p>
            {submitState.depositAmount && !submitState.paidInFull ? (
              <p className="mt-1 text-sm font-medium text-navy">
                £{submitState.depositAmount.toFixed(2)} deposit paid · balance to settle on collection
              </p>
            ) : null}
            <div className="mt-6 border border-border bg-card p-5 text-left" style={{ borderRadius: "5px" }}>
              <div className="flex items-center gap-2 text-sm font-medium text-navy">
                {confirmedOrder.slot.type === "delivery" ? <Truck className="h-4 w-4 text-teal" /> : <Store className="h-4 w-4 text-teal" />}
                {confirmedOrder.slot.label}
              </div>
              <div className="mt-3 flex items-start gap-2 border-t border-border pt-3">
                <Gift className={`mt-0.5 h-4 w-4 shrink-0 ${confirmedOrder.isChristmas ? "text-[#1a3a2a]" : "text-teal"}`} />
                <p className={`text-xs ${confirmedOrder.isChristmas ? "text-[#1a3a2a]/70" : "text-text-light"}`}>
                  {submitState.paidInFull
                    ? `Your payment of £${submitState.estimatedTotal.toFixed(2)} has been taken. We'll be in touch if anything changes once your order is prepared.`
                    : submitState.depositAmount
                    ? `Your £${submitState.depositAmount.toFixed(2)} deposit is paid. The remaining balance will be confirmed and settled once your order is weighed and prepared, a few days before your ${confirmedOrder.slot.type === "delivery" ? "delivery" : "collection"} date.`
                    : "You haven't been charged yet. We've verified your card and will take payment automatically a few days before your delivery or collection date, once your order is weighed, no action needed from you."}
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center gap-3">
              <Link
                href="/#shop"
                className="inline-block bg-lobster px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-lobster/90"
                style={{ borderRadius: "6px" }}
              >
                Place Another Order
              </Link>
              <p className="text-xs text-text-light">
                Need to order for a different date? Start a new order.
              </p>
              <Link href="/" className="text-xs text-text-light hover:text-navy">
                Back to Home
              </Link>
            </div>
          </div>
        </section>
        <footer className="mt-auto border-t border-border bg-navy">
          <div className="mx-auto max-w-6xl px-6 py-10">
            <div className="flex items-center justify-between">
              <Image src="/logo-alt.svg" alt="Steve Hatt" width={120} height={50} className="h-8 w-auto" />
              <p className="text-xs text-white/40">&copy; {new Date().getFullYear()} Steve Hatt Fishmongers</p>
            </div>
          </div>
        </footer>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col">
      <AnnouncementBanner />
      <Header />

      <section className="flex-1 bg-cream">
        <div className="mx-auto max-w-6xl px-6 py-12">
          {/* Step indicator: Delivery, Address, Payment. Finished steps can be clicked to go back. */}
          <div className="mb-8 flex items-center gap-3">
            {STEPS.map((s, i) => {
              const currentIndex = STEPS.findIndex((x) => x.id === step);
              const done = i < currentIndex;
              const current = i === currentIndex;
              return (
                <div key={s.id} className="flex items-center gap-3">
                  {i > 0 && <div className="h-px w-8 bg-border" />}
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => done && setStep(s.id)}
                    className={`flex items-center gap-2 text-sm font-medium ${current ? "text-navy" : done ? "text-text-light hover:text-navy" : "cursor-default text-text-light"}`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center text-xs font-medium ${done ? "bg-teal text-white" : current ? "bg-navy text-white" : "bg-border text-text-light"}`}
                      style={{ borderRadius: "50%" }}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                    </span>
                    {s.label}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {step === "delivery" ? (
                <>
                  {/* 1. When do you want it? Only asked while Christmas pre-ordering is running -
                      the rest of the year every order is a normal one, so there's nothing to ask. */}
                  {christmasShopActive && (
                    <>
                      <h2 className="font-serif text-2xl font-bold text-navy">
                        When would you like your order?
                      </h2>
                      <p className="mt-1 text-sm text-text-light">
                        An order goes out on a single date, so Christmas and everyday orders need placing
                        separately.
                      </p>

                      <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        <button
                          onClick={() => chooseOrderType("standard")}
                          className={`flex items-center gap-3 border p-5 text-left transition-colors ${orderType === "standard" ? "border-navy bg-navy/5" : "border-border bg-white hover:border-navy/30"}`}
                          style={{ borderRadius: "6px" }}
                        >
                          <Truck className={`h-5 w-5 ${orderType === "standard" ? "text-navy" : "text-text-light"}`} />
                          <div>
                            <p className="text-sm font-medium text-navy">As soon as possible</p>
                            <p className="text-xs text-text-light">Next-day delivery or collection</p>
                          </div>
                          {orderType === "standard" && <Check className="ml-auto h-4 w-4 text-navy" />}
                        </button>
                        <button
                          onClick={() => chooseOrderType("christmas")}
                          className={`flex items-center gap-3 border p-5 text-left transition-colors ${orderType === "christmas" ? "border-[#1a3a2a] bg-[#e8f5ed]" : "border-[#1a3a2a]/20 bg-[#e8f5ed]/30 hover:border-[#1a3a2a]/40"}`}
                          style={{ borderRadius: "6px" }}
                        >
                          <Gift className={`h-5 w-5 ${orderType === "christmas" ? "text-[#1a3a2a]" : "text-[#1a3a2a]/50"}`} />
                          <div>
                            <p className={`text-sm font-medium ${orderType === "christmas" ? "text-[#1a3a2a]" : "text-navy"}`}>For Christmas</p>
                            <p className={`text-xs ${orderType === "christmas" ? "text-[#1a3a2a]/70" : "text-text-light"}`}>{christmasFulfilment === "collection" ? "Collection" : "Delivery or collection"}, {christmasRangeLabel(christmasDates)}</p>
                          </div>
                          {orderType === "christmas" && <Check className="ml-auto h-4 w-4 text-[#1a3a2a]" />}
                        </button>
                      </div>
                      {orderType !== "standard" && items.some((item) => orderUnitPrice(item, true) !== orderUnitPrice(item, false)) && (
                        <div className="relative mt-3 overflow-hidden border border-[#1a3a2a]/20 bg-[#e8f5ed]/50 px-4 py-3" style={{ borderRadius: "5px" }}>
                          <Snowflake className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 text-[#1a3a2a]/5" aria-hidden />
                          <p className="relative text-sm text-[#1a3a2a]/80">
                            Some items in your basket have a different price for Christmas, reflecting higher
                            market prices over the festive period. Prices shown elsewhere on the site are
                            unaffected, this only applies once you choose to order for Christmas, and is reflected
                            in the totals below.
                          </p>
                        </div>
                      )}
                      <OrderTypeConfirm
                        target={pendingOrderType}
                        christmasDates={christmasDates}
                        disabledSlots={disabledSlots}
                        lastOrder={lastOrderLabel}
                        onConfirm={() => {
                          if (pendingOrderType) applyOrderType(pendingOrderType);
                          setPendingOrderType(null);
                        }}
                        onCancel={() => setPendingOrderType(null)}
                      />
                      {christmasBlockedReason && (
                        <p className="mt-3 text-sm text-red-600">{christmasBlockedReason}</p>
                      )}
                    </>
                  )}

                  {/* 2. Postcode check */}
                  {christmasCollectionOnly && (
                    <div className="mt-8 flex items-center gap-3 border border-border bg-card p-5" style={{ borderRadius: "5px" }}>
                      <Store className="h-5 w-5 text-navy" />
                      <div>
                        <p className="text-sm font-medium text-navy">Click & Collect · 88 Essex Road · Free</p>
                        <p className="text-xs text-text-light">Christmas orders are collection only. There is no delivery over Christmas.</p>
                      </div>
                    </div>
                  )}
                  {orderType && !christmasCollectionOnly && (
                    <div className={`${christmasShopActive ? "mt-8" : ""} border border-border bg-card p-5`} style={{ borderRadius: "5px" }}>
                      <p className="mb-1 text-sm font-medium text-navy">Enter your postcode</p>
                      <p className="mb-3 text-xs text-text-light">We&apos;ll check if we can deliver to you, or you can collect from our shop.</p>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-light" />
                          <input
                            type="text"
                            placeholder="e.g. N1 8LU"
                            value={postcode}
                            onChange={(e) => { setPostcode(e.target.value); if (postcodeStatus !== "idle") { setPostcodeStatus("idle"); setSlotType(null); setSelectedSlot(null); } }}
                            onKeyDown={(e) => e.key === "Enter" && handlePostcodeCheck()}
                            className="w-full border border-border bg-white py-2.5 pl-9 pr-4 text-sm text-navy outline-none placeholder:text-text-light/50 focus:border-navy"
                            style={{ borderRadius: "3px" }}
                          />
                        </div>
                        <button
                          onClick={handlePostcodeCheck}
                          className="shrink-0 bg-teal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal/90"
                          style={{ borderRadius: "6px" }}
                        >
                          Check
                        </button>
                      </div>

                      {postcodeStatus === "valid" && (
                        <div className="mt-3 flex items-center gap-1.5 text-xs text-teal">
                          <CheckCircle className="h-3.5 w-3.5" />
                          We deliver to your area. Choose delivery or collection below.
                        </div>
                      )}
                      {postcodeStatus === "out-of-zone" && (
                        <div className="mt-3 flex items-start gap-1.5 text-xs text-text-light">
                          <Store className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
                          <span>
                            We don&apos;t currently deliver to your area, but you can collect from <strong>88 Essex Road</strong>. Choose a collection slot below.
                          </span>
                        </div>
                      )}
                      {postcodeStatus === "invalid" && (
                        <div className="mt-3 flex items-center gap-1.5 text-xs text-lobster">
                          <XCircle className="h-3.5 w-3.5" />
                          Please enter a valid UK postcode (e.g. N1 8LU)
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Delivery or collection (only if in zone - out of zone auto-sets collection) */}
                  {postcodeStatus === "valid" && !christmasCollectionOnly && (
                    <>
                      <h2 className="mt-8 font-serif text-2xl font-bold text-navy">
                        Delivery or collection?
                      </h2>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <button
                          onClick={() => { setSlotType("delivery"); setSelectedSlot(null); }}
                          disabled={christmasCollectionOnly}
                          className={`flex items-center gap-3 border p-4 text-left transition-colors ${christmasCollectionOnly ? "cursor-not-allowed border-border bg-white opacity-50" : slotType === "delivery" ? "border-navy bg-navy/5" : "border-border bg-white hover:border-navy/30"}`}
                          style={{ borderRadius: "6px" }}
                        >
                          <Truck className={`h-5 w-5 ${slotType === "delivery" ? "text-navy" : "text-text-light"}`} />
                          <div>
                            <p className="text-sm font-medium text-navy">Delivery</p>
                            <p className="text-xs text-text-light">{christmasCollectionOnly ? "Not available for Christmas" : `To ${postcode.toUpperCase()} · £5.00`}</p>
                          </div>
                          {slotType === "delivery" && <Check className="ml-auto h-4 w-4 text-navy" />}
                        </button>
                        <button
                          onClick={() => { setSlotType("collection"); setSelectedSlot(null); }}
                          className={`flex items-center gap-3 border p-4 text-left transition-colors ${slotType === "collection" ? "border-navy bg-navy/5" : "border-border bg-white hover:border-navy/30"}`}
                          style={{ borderRadius: "6px" }}
                        >
                          <Store className={`h-5 w-5 ${slotType === "collection" ? "text-navy" : "text-text-light"}`} />
                          <div>
                            <p className="text-sm font-medium text-navy">Click & Collect</p>
                            <p className="text-xs text-text-light">88 Essex Road · Free</p>
                          </div>
                          {slotType === "collection" && <Check className="ml-auto h-4 w-4 text-navy" />}
                        </button>
                      </div>
                    </>
                  )}

                  {/* Delivery minimum: blocks continuing while the basket is under it */}
                  {slotType === "delivery" && shortfall > 0 && (
                    <div className="mt-6 flex items-start gap-3 border border-lobster/30 bg-lobster/5 p-4" style={{ borderRadius: "5px" }}>
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-lobster" />
                      <div>
                        <p className="text-sm text-navy">{deliveryMinimumMessage(shortfall)}</p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                          <Link href="/shop" className="text-navy underline">
                            Add more to your basket
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setSlotType("collection");
                              setSelectedSlot(null);
                            }}
                            className="text-navy underline"
                          >
                            Choose click &amp; collect instead
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4. Slot picker */}
                  {showSlots && (
                    <>
                      <h2 className="mt-8 font-serif text-2xl font-bold text-navy">
                        {orderType === "christmas" ? (slotsEnabled ? "Choose your Christmas slot" : "Choose your Christmas day") : slotsEnabled ? "Choose your slot" : "Choose your date"}
                      </h2>
                      <p className="mt-1 text-sm text-text-light">
                        {orderType === "christmas"
                          ? christmasCollectionOnly ? "Select your preferred collection date for Christmas." : "Select your preferred delivery or collection date for Christmas."
                          : slotType === "delivery"
                            ? slotsEnabled
                            ? "Select a delivery date and time."
                            : "Select a delivery date."
                            : "Select a collection date."}
                      </p>
                      {orderType === "christmas" && (
                        <p
                          className="mt-3 border border-[#1a3a2a]/15 bg-[#e8f5ed] px-4 py-3 text-xs leading-relaxed text-[#1a3a2a]"
                          style={{ borderRadius: "10px" }}
                        >
                          <strong>Christmas closing times:</strong>{" "}
                          {christmasCollectionOnly ? "please collect within the time shown for your slot." : "please collect, or be available for delivery, within the time shown for your slot."}
                          {lastOrderLabel ? ` ${lastDaySentence(lastOrderLabel).replace(/\.$/, "")}${reopenLabel ? `, and online ordering stays closed until ${reopenLabel}` : ""}.` : ""}
                        </p>
                      )}

                      {slots.length > 0 ? (
                        <div
                          className="mt-4 max-h-80 space-y-1.5 overflow-y-auto border border-border p-2"
                          style={{ borderRadius: "5px" }}
                        >
                          {slots.map((slot, i) => {
                            const isSelected = selectedSlot?.label === slot.label && selectedSlot?.type === slot.type;
                            const isXmas = orderType === "christmas";
                            return (
                              <button
                                key={`${slot.label}-${i}`}
                                onClick={() => setSelectedSlot(slot)}
                                className={`flex w-full items-center justify-between border px-4 py-3 text-left text-sm transition-colors ${
                                  isSelected
                                    ? isXmas ? "border-[#1a3a2a] bg-[#e8f5ed]" : "border-navy bg-navy/5"
                                    : isXmas ? "border-[#1a3a2a]/20 bg-[#e8f5ed]/30 hover:border-[#1a3a2a]/40" : "border-border bg-white hover:border-navy/30"
                                }`}
                                style={{ borderRadius: "6px" }}
                              >
                                <div className="flex items-center gap-3">
                                  {slot.type === "delivery" ? (
                                    <Truck className={`h-4 w-4 ${isSelected ? (isXmas ? "text-[#1a3a2a]" : "text-navy") : (isXmas ? "text-[#1a3a2a]/50" : "text-text-light")}`} />
                                  ) : (
                                    <Store className={`h-4 w-4 ${isSelected ? (isXmas ? "text-[#1a3a2a]" : "text-navy") : (isXmas ? "text-[#1a3a2a]/50" : "text-text-light")}`} />
                                  )}
                                  <span className={isSelected ? (isXmas ? "text-[#1a3a2a]" : "text-navy") : (isXmas ? "text-[#1a3a2a]/70" : "text-text-light")}>
                                    {slot.label}
                                  </span>
                                  {dayNoteFor(toSlotInstant(slot.date).toISOString(), dayNotes, openingDays) && (
                                    <span className="text-xs font-bold text-lobster">{dayNoteFor(toSlotInstant(slot.date).toISOString(), dayNotes, openingDays)}</span>
                                  )}
                                </div>
                                {isSelected && <Check className={`h-4 w-4 ${isXmas ? "text-[#1a3a2a]" : "text-navy"}`} />}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-4 border border-border bg-card p-6 text-center" style={{ borderRadius: "5px" }}>
                          <p className="text-sm font-medium text-navy">
                            {orderType === "christmas" && slotType === "delivery"
                              ? "No Christmas delivery days are available."
                              : `No ${orderType === "christmas" ? "Christmas" : "delivery or collection"} dates are available.`}
                          </p>
                          <p className="mt-1 text-xs text-text-light">
                            {orderType === "christmas"
                              ? slotType === "delivery"
                                ? "Christmas orders can be collected from 88 Essex Road. Please choose Click & Collect above."
                                : "Please check back soon, or contact the shop for help."
                              : "Please try again shortly, or contact the shop for help."}
                          </p>
                        </div>
                      )}

                      {/* Only explained when the part-payment flow is on, which is the unusual case. Paying in
                          full is how every order works, so there's nothing to say about it. */}
                      {orderType === "christmas" && selectedSlot && christmasUseDepositFlow && (
                        <div className="mt-4 border border-[#1a3a2a]/20 bg-[#e8f5ed] p-4" style={{ borderRadius: "5px" }}>
                          <div className="flex items-start gap-3">
                            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#1a3a2a]" />
                            <div>
                              <p className="text-sm font-medium text-[#1a3a2a]">Christmas Pre-Order</p>
                              <p className="mt-1 text-xs leading-relaxed text-[#1a3a2a]/70">
                                We&apos;ll verify your card now, you won&apos;t be charged today. Payment is taken automatically a few
                                days before your delivery or collection date, once your order is weighed, with no action needed from
                                you.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Continue to payment */}
                  <button
                    onClick={() => canProceedToPayment && setStep("address")}
                    disabled={!canProceedToPayment}
                    className={`mt-8 w-full px-6 py-3.5 text-sm font-medium tracking-wide text-white transition-colors md:w-auto ${canProceedToPayment ? "bg-lobster hover:bg-lobster/90" : "cursor-not-allowed bg-gray-300"}`}
                    style={{ borderRadius: "6px" }}
                  >
                    Continue to Address
                  </button>
                </>
              ) : step === "address" ? (
                <>
                  <button
                    onClick={() => setStep("delivery")}
                    className="mb-4 flex items-center gap-1 text-sm text-text-light transition-colors hover:text-navy"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Change delivery slot
                  </button>

                  {summarySlot && (
                    <div className="mb-6 flex items-center gap-3 border border-border bg-card px-4 py-3" style={{ borderRadius: "5px" }}>
                      {summarySlot.type === "delivery" ? <Truck className="h-4 w-4 text-teal" /> : <Store className="h-4 w-4 text-teal" />}
                      <span className="text-sm text-navy">{summarySlot.label}</span>
                      {isChristmasOrder && (
                        <span className="bg-[#1a3a2a] px-1.5 py-0.5 text-[10px] font-medium text-white" style={{ borderRadius: "2px" }}>
                          Christmas Pre-Order
                        </span>
                      )}
                    </div>
                  )}

                  <h2 className="font-serif text-2xl font-bold text-navy">Your details</h2>
                  <p className="mt-1 text-sm text-text-light">
                    {slotType === "delivery"
                      ? "Where should we deliver, and how can we reach you?"
                      : "How can we reach you about your order?"}
                  </p>
                  {!isSignedIn && (
                    <div
                      className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-navy/15 bg-sand px-4 py-3"
                      style={{ borderRadius: "5px" }}
                    >
                      <p className="text-sm text-navy">
                        <strong className="font-medium">Have an account, or want one?</strong> Save your details and
                        track your orders. No password needed.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href="/account/login?next=checkout"
                          className="bg-navy px-4 py-2 text-xs font-medium tracking-wide text-white transition-colors hover:bg-navy/90"
                          style={{ borderRadius: "6px" }}
                        >
                          Create an account
                        </Link>
                        <Link
                          href="/account/login?next=checkout"
                          className="border border-navy px-4 py-2 text-xs font-medium tracking-wide text-navy transition-colors hover:bg-navy/5"
                          style={{ borderRadius: "6px" }}
                        >
                          Sign in
                        </Link>
                      </div>
                    </div>
                  )}

                  <div className="mt-6 border border-border bg-card p-6" style={{ borderRadius: "5px" }}>
                    <ContactAddressForm value={contact} onChange={setContact} showAddress={slotType === "delivery"} />
                  </div>

                  <button
                    onClick={() => detailsComplete && setStep("payment")}
                    disabled={!detailsComplete}
                    className={`mt-8 w-full px-6 py-3.5 text-sm font-medium tracking-wide text-white transition-colors md:w-auto ${detailsComplete ? "bg-lobster hover:bg-lobster/90" : "cursor-not-allowed bg-gray-300"}`}
                    style={{ borderRadius: "6px" }}
                  >
                    Continue to Payment
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setStep("address")}
                    className="mb-4 flex items-center gap-1 text-sm text-text-light transition-colors hover:text-navy"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Change details
                  </button>

                  {summarySlot && (
                    <div className="mb-6 flex items-center gap-3 border border-border bg-card px-4 py-3" style={{ borderRadius: "5px" }}>
                      {summarySlot.type === "delivery" ? <Truck className="h-4 w-4 text-teal" /> : <Store className="h-4 w-4 text-teal" />}
                      <span className="text-sm text-navy">{summarySlot.label}</span>
                      {isChristmasOrder && (
                        <span className="bg-[#1a3a2a] px-1.5 py-0.5 text-[10px] font-medium text-white" style={{ borderRadius: "2px" }}>
                          Christmas Pre-Order
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    className="mb-6 flex items-start justify-between gap-3 border border-border bg-card px-4 py-3 text-sm"
                    style={{ borderRadius: "5px" }}
                  >
                    <div>
                      <p className="font-medium text-navy">
                        {contact.firstName} {contact.lastName}
                      </p>
                      <p className="text-text-light">
                        {contact.email} · {contact.phone}
                      </p>
                      {slotType === "delivery" && (
                        <p className="text-text-light">
                          {[contact.address.line1, contact.address.line2, contact.address.city, contact.address.postcode]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                    <button type="button" onClick={() => setStep("address")} className="shrink-0 text-xs text-navy underline">
                      Edit
                    </button>
                  </div>

                  <label className="mb-6 flex items-start gap-2.5 text-sm text-text-light">
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(e) => setMarketingOptIn(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-navy"
                    />
                    <span>Keep me posted with occasional news and seasonal offers from Steve Hatt. You can unsubscribe at any time.</span>
                  </label>

                  {submitState.phase === "requires_action" ? (
                    <div className="mt-6">
                      {isBankRedirect(submitState.challenge) ? (
                        <ThreeDSRedirect redirect={submitState.challenge} />
                      ) : (
                        <ThreeDSChallenge onComplete={handleThreeDSComplete} />
                      )}
                    </div>
                  ) : submitState.phase === "submitting" || submitState.phase === "confirming" ? (
                    <div
                      className="mt-6 flex flex-col items-center gap-3 border border-border bg-card p-10 text-center"
                      style={{ borderRadius: "5px" }}
                    >
                      <Loader2 className="h-6 w-6 animate-spin text-navy" />
                      <p className="text-sm text-navy">
                        {submitState.phase === "confirming" ? "Confirming your payment…" : "Placing your order…"}
                      </p>
                      <p className="text-xs text-text-light">Please don&apos;t close this window or click away.</p>
                    </div>
                  ) : (
                    <div className="mt-6">
                      <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
                        <h3 className="font-serif text-xl font-bold text-navy">Payment</h3>
                        <span className="flex items-center gap-1.5 text-xs text-text-light">
                          <CreditCard className="h-3.5 w-3.5 text-teal" />
                          Secure card payment
                        </span>
                      </div>
                      <SandboxNotice />
                      <div className="mt-4">
                        <PaymentPanel amount={displayEstimatedTotal + deliveryCost} onToken={handleToken} disabled={!detailsComplete} />
                      </div>
                      {!isSignedIn && (
                        <p className="mt-2 text-xs text-text-light">
                          We&apos;ll save your details so you can track this order and sign in next time, no
                          password needed.
                        </p>
                      )}
                    </div>
                  )}

                  {(submitState.phase === "declined" || submitState.phase === "error") && (
                    <div className="mt-4 flex items-start gap-2 border border-lobster/30 bg-lobster/5 p-4" style={{ borderRadius: "5px" }}>
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-lobster" />
                      <div>
                        <p className="text-sm text-navy">
                          {submitState.phase === "declined" ? submitState.reason : submitState.message}
                        </p>
                        <button onClick={resetSubmit} className="mt-1 text-xs text-navy underline">
                          Try again
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-text-light">
                    <CreditCard className="h-3.5 w-3.5" />
                    Secure payment · Your details are encrypted
                  </div>
                </>
              )}
            </div>

            {/* Order summary sidebar */}
            <div className="lg:col-span-1">
              <div className="border border-border bg-card p-6" style={{ borderRadius: "5px" }}>
                <h2 className="font-serif text-lg font-semibold text-navy">Order Summary</h2>

                <div className="mt-4 space-y-3">
                  {items.map((item) => (
                      <div key={item.id} className="flex items-center gap-3">
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden bg-sand" style={{ borderRadius: "3px" }}>
                          <Image src={item.product.image} alt={item.product.name} fill sizes="40px" className="object-cover" />
                        </div>
                        <div className="flex-1 text-xs">
                          <p className="font-medium text-navy">{item.product.name}</p>
                          <p className="text-text-light">{item.preparation}</p>
                        </div>
                        <span className="text-xs font-medium text-navy">£{(displayUnitPrice(item) * item.quantity).toFixed(2)}</span>
                      </div>
                  ))}
                </div>

                <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between text-text-light">
                    <span>Subtotal</span>
                    <span>£{displayEstimatedTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-text-light">
                    <span>{slotType === "delivery" ? "Delivery" : slotType === "collection" ? "Collection" : "Fulfilment"}</span>
                    <span>{!slotType ? "-" : slotType === "collection" ? "Free" : "£5.00"}</span>
                  </div>
                  <div className="border-t border-border pt-2">
                    <div className="flex justify-between font-semibold text-navy">
                      <span>Total</span>
                      <span>£{(displayEstimatedTotal + deliveryCost).toFixed(2)}</span>
                    </div>
                  </div>
                </div>


                <Link href="/cart" className="mt-4 block text-center text-xs text-text-light hover:text-navy">
                  ← Back to basket
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-border bg-navy">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="flex items-center justify-between">
            <Image src="/logo-alt.svg" alt="Steve Hatt" width={120} height={50} className="h-8 w-auto" />
            <p className="text-xs text-white/40">&copy; {new Date().getFullYear()} Steve Hatt Fishmongers</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
