import type { ReactNode } from "react";
import {
  CalendarDays,
  CalendarOff,
  Check,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Gift,
  MessageSquareText,
  RefreshCw,
  ShoppingBasket,
  Snowflake,
  type LucideIcon,
} from "lucide-react";
import { getProductSourceInfo } from "@/lib/product-source";

const pillars = [
  { title: "One shop, all year", text: "The everyday shop and the Christmas shop are brought together, with a switch for Christmas ordering and its dated slots." },
  { title: "Fast and responsive", text: "A modern front end that loads quickly and responds instantly, so customers browse and order without waiting." },
  { title: "Better product information", text: "Origin, preparation, storage and sustainability on every product, so customers know exactly what they are buying." },
  { title: "Accurate, and run by you", text: "Product information is kept in Airtable, checked and owned by the shop, and updated with one click." },
];

const steps = [
  { title: "Update products", text: "Edit prices, stock and Christmas prices in Airtable, then press Sync now." },
  { title: "Switch Christmas on", text: "Use the switch on the Products page, on the day you choose." },
  { title: "Customer orders", text: "They pay in full at checkout and get a confirmation email." },
  { title: "Prepare the order", text: "It appears under Orders being prepared, already paid." },
  { title: "Mark complete", text: "Press Mark complete once it is collected or delivered. It does not take payment." },
  { title: "Refund if needed", text: "Owner/super-admin can refund in the admin; customer and staff get confirmation emails." },
];

const GREEN = "#1a3a2a";

/** One collapsible section: an icon, a title and a one-line summary, then the detail when opened. */
function Section({ icon: Icon, title, blurb, children }: { icon: LucideIcon; title: string; blurb: string; children: ReactNode }) {
  return (
    <details className="group border border-border bg-white shadow-sm" style={{ borderRadius: "20px" }}>
      <summary className="flex cursor-pointer list-none items-center gap-4 p-5 [&::-webkit-details-marker]:hidden">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-cream text-navy" style={{ borderRadius: "999px" }}>
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-navy">{title}</span>
          <span className="block text-sm text-text-light">{blurb}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-text-light transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border px-5 pt-4 pb-5 text-sm leading-relaxed text-text-light">{children}</div>
    </details>
  );
}

/** A heading for a group of sections. */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-8">
      <p className="text-xs font-medium tracking-widest text-text-light uppercase">{label}</p>
      <div className="mt-3 grid items-start gap-4 md:grid-cols-2">{children}</div>
    </div>
  );
}

/** The date rule again, as a short green strip inside the sections where it matters. */
function DateRuleNote() {
  return (
    <p className="flex items-start gap-2 bg-[#e8f5ed] px-3 py-2.5 text-[#1a3a2a]" style={{ borderRadius: "10px" }}>
      <Snowflake className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <strong>The date decides.</strong> Only a delivery or collection date on one of the Christmas days you pick makes
        a Christmas order. Those days are never offered for a normal order, and normal dates are never offered for a
        Christmas one. The day the customer places the order makes no difference.
      </span>
    </p>
  );
}

export default function AdminGuidePage() {
  const source = getProductSourceInfo();
  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-navy">Admin Guide</h1>
      <p className="mt-2 text-sm text-text-light">How orders, slots, Christmas and the product sync work.</p>

      <section className="mt-6 bg-navy p-6" style={{ borderRadius: "20px" }}>
        <p className="text-xs font-medium tracking-widest text-teal uppercase">The aim of this rebuild</p>
        <h2 className="mt-2 font-serif text-xl font-bold text-white">
          One shop for the whole year: faster to use, with better product information.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/80">
          The everyday shop and the Christmas shop now live together, on a front end built for speed. Each product carries
          fuller information (origin, preparation, storage and sustainability), which the shop checks and keeps accurate in Airtable.
          WordPress and WooCommerce stay as the back shop, where products and orders live.
        </p>
        <div className="mt-5 grid w-full gap-4 sm:grid-cols-2">
          {pillars.map((p) => (
            <div key={p.title} className="w-full bg-white/10 p-5" style={{ borderRadius: "14px" }}>
              <p className="text-sm font-medium text-white">{p.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-white/75">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* The rule that matters most, stated once loudly. */}
      <section className="mt-6 border border-[#1a3a2a]/20 bg-[#e8f5ed] p-6" style={{ borderRadius: "20px" }}>
        <p className="flex items-center gap-2 text-xs font-medium tracking-widest text-[#1a3a2a] uppercase">
          <Snowflake className="h-4 w-4" />
          The one rule to remember
        </p>
        <h2 className="mt-2 font-serif text-3xl font-bold text-[#1a3a2a]">The date decides</h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#1a3a2a]/80">
          Whether an order is a Christmas order depends <strong>only on the delivery or collection date</strong> the customer
          picks. It does not matter when they place the order, or what is in the basket.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="border border-border bg-white p-5" style={{ borderRadius: "14px" }}>
            <p className="text-xs font-medium tracking-widest text-text-light uppercase">Any other date</p>
            <p className="mt-1 font-serif text-lg font-bold text-navy">A normal order</p>
            <ul className="mt-3 space-y-1.5 text-sm text-text-light">
              {["Normal prices", "Paid in full at checkout", "Marked Standard order"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-teal" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="p-5 text-white" style={{ borderRadius: "14px", backgroundColor: GREEN }}>
            <p className="text-xs font-medium tracking-widest text-white/60 uppercase">The Christmas days you pick</p>
            <p className="mt-1 flex items-center gap-2 font-serif text-lg font-bold">
              <Snowflake className="h-4 w-4" />
              A Christmas order
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-white/85">
              {[
                "Christmas prices, where a product has one",
                "Paid in full at checkout",
                "Marked Christmas order, with a snowflake",
                "Products marked Excluded can't be on it",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-white" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-6 text-xs font-medium tracking-widest text-[#1a3a2a] uppercase">Examples</p>
        <ul className="mt-2 space-y-2 text-sm text-[#1a3a2a]/85">
          {[
            {
              tag: "Normal",
              text: "Ordered on 19 November for a date in early December. A normal order at normal prices, even if the customer plans to freeze it for Christmas.",
            },
            {
              tag: "Christmas",
              text: "Ordered on 19 November for one of the Christmas days you picked. A Christmas order at Christmas prices. The day they order changes nothing.",
            },
            {
              tag: "Closed",
              text: "Anything after the last order day you set. Online ordering is closed, whatever date they want.",
            },
          ].map((e) => (
            <li key={e.tag} className="flex items-start gap-3 bg-white/70 p-3" style={{ borderRadius: "10px" }}>
              <span
                className="mt-0.5 w-20 shrink-0 px-2 py-0.5 text-center text-[11px] font-semibold text-white"
                style={{ borderRadius: "999px", backgroundColor: e.tag === "Christmas" ? GREEN : e.tag === "Closed" ? "#b42318" : "#1f3a5f" }}
              >
                {e.tag}
              </span>
              <span>{e.text}</span>
            </li>
          ))}
        </ul>

        <p className="mt-5 max-w-3xl text-xs leading-relaxed text-[#1a3a2a]/70">
          At checkout the customer first picks Standard or Christmas, which only decides which dates they are shown. The
          date they end up choosing is what counts. The website checks it again itself when the order is placed, so a page
          left open, or an altered request, cannot give a normal date Christmas prices, or a Christmas date normal prices.
        </p>
      </section>

      <section className="mt-6 border border-border bg-white p-6 shadow-sm" style={{ borderRadius: "20px" }}>
        <h2 className="font-medium text-navy">How it works, at a glance</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-6 lg:gap-0">
          {steps.map((step, i) => (
            <li key={step.title} className="relative lg:px-3 lg:text-center">
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute top-5 left-1/2 hidden h-px w-full bg-border lg:block" />
              )}
              <span
                className="relative z-10 flex h-10 w-10 items-center justify-center bg-navy text-sm font-medium text-white lg:mx-auto"
                style={{ borderRadius: "999px" }}
              >
                {i + 1}
              </span>
              <p className="mt-3 text-sm font-medium text-navy">{step.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-text-light">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-10 text-sm font-medium text-navy">Detailed reference</p>
      <p className="mt-1 text-sm text-text-light">Open any section below for the full detail.</p>

      <Group label="Every day">
        <Section icon={ClipboardList} title="The Orders page" blurb="Tiles, colours and sorting.">
          <p>
            The Orders page has two tabs: <strong className="text-navy">Open orders</strong> and{" "}
            <strong className="text-navy">Completed</strong>. Completed has a tab for each year from 2020, with pagination,
            and shows the completed and refunded orders placed in that year. Each card shows the payment method, the
            Cardstream transaction ID, the date paid (when recorded) and a green tick beside the payment line.
          </p>
          <p>
            Each open order is a tile. The coloured bar at the top says <strong className="text-navy">Delivery</strong> (red)
            or <strong className="text-navy">Collection</strong> (blue), and whether it is a{" "}
            <strong className="text-navy">Christmas order</strong> (with a snowflake) or a Standard order. Underneath are
            the order number, the customer, the delivery or collection time, and the items with their quantities and
            estimated weights. Delivery tiles also have a pink <strong className="text-navy">Deliver to</strong> box with
            the address and phone number, so whoever is driving has everything on the tile. The admin no longer shows an
            &quot;Overdue&quot; warning; work from the collection or delivery date shown on the tile.
          </p>
          <p>
            Orders imported from the old websites appear under Completed in their year, with a{" "}
            <strong className="text-navy">From the old website</strong> or{" "}
            <strong className="text-navy">From the old Christmas shop</strong> label. They are history only: they cannot be
            refunded, reopened, captured or marked complete from the admin.
          </p>
<p>
            Use the <strong className="text-navy">Sort by</strong> buttons at the top to reorder the tiles:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Oldest First (the default) or Newest First.</li>
            <li>Delivery or Collection Date, soonest first.</li>
            <li>Customer A to Z.</li>
            <li>Delivery First, Collection First, or Christmas First.</li>
          </ul>
          <p>
            Each tile also shows a <strong className="text-navy">Placed</strong> date so you can see when the order was created. Pending Christmas pre-orders appear in their own read-only section at the bottom, only when there are any. <strong className="text-navy">View website</strong> in the left-hand menu (or the Steve Hatt name above it) opens the shop&apos;s front page in a new tab. The left-hand menu also has a <strong className="text-navy">WordPress Admin</strong> link that opens the WordPress dashboard. The red <strong className="text-navy">Sign out</strong> button is at the bottom of the menu.
          </p>
        </Section>

        <Section icon={CalendarDays} title="Delivery and collection slots" blurb="Switch slots on or off, months ahead.">
          <p>
            The <strong className="text-navy">Delivery slots</strong> page lists every day customers can book, about five
            months ahead, with one tab for each month. Each day has three slots: Delivery morning (9am-12pm), Delivery
            afternoon (12pm-5pm) and Collection (7am-5pm). Everything is on unless you switch it off.
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Click a slot to switch it <strong className="text-navy">On</strong> or{" "}
              <strong className="text-navy">Off</strong>. Use <strong className="text-navy">Switch day off</strong> for a
              whole day, or <strong className="text-navy">Switch month off</strong> for the open month.
            </li>
            <li>
              Click <strong className="text-navy">Save changes</strong>. It is live on the website straight away, with no
              redeploy. A tab shows how many slots are off in that month.
            </li>
          </ol>
          <p>
            A slot that is off is hidden at checkout, and refused even if a customer already had the page open. Orders
            already placed for it are not cancelled.
          </p>
          <p>
            At the top of the page, <strong className="text-navy">Customers choose a time window at checkout</strong> is the
            master switch. Slide it off and click <strong className="text-navy">Save changes</strong> to take away the morning,
            afternoon and collection windows for everyone: customers still pick a delivery or collection date, but not a
            time. A date is still offered unless all of its slots are switched off below. Christmas orders still pick one of
            the Christmas days. Slide it on again to bring the windows back.
          </p>
          <p>
            Below it, <strong className="text-navy">Christmas delivery and collection days</strong> shows the days that are
            picked. Click <strong className="text-navy">Choose days</strong> to open a December calendar, click the days
            customers can book, and <strong className="text-navy">Save changes</strong>. Those days carry a snowflake in the
            list below, where you can still switch individual slots off. They are only offered for Christmas orders, never for
            a normal one.
          </p>
          <p>
            If the shop does not deliver on the Christmas days, switch{" "}
            <strong className="text-navy">Delivery, morning</strong> and <strong className="text-navy">Delivery, afternoon</strong>{" "}
            off for each of them and leave <strong className="text-navy">Collection</strong> on, then Save changes. A customer
            who picks Christmas and then Delivery is told there are no Christmas delivery days and is pointed to Click &amp;
            Collect.
          </p>
          <p>
            Sundays, Mondays and the Christmas break (25 December to 3 January) are never offered, so they are not
            listed. Customers can only book about three weeks ahead, plus the Christmas dates once Christmas is on, so
            switching off a later day simply closes it in advance. Good Friday is still listed, so switch it off if you
            are closed.
          </p>
          <DateRuleNote />
          <p>Christmas dates carry a snowflake and a Christmas tag in the list.</p>
        </Section>

        <Section icon={CreditCard} title="Payments and orders" blurb="Paid in full, refunds and weights.">
          <p>
            <strong className="text-navy">Every order is paid in full at checkout</strong>, Christmas or not. The
            customer&apos;s card is charged the full total straight away and they get a confirmation email.
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              The order arrives on the <strong className="text-navy">Orders</strong> page under{" "}
              <strong className="text-navy">Orders being prepared</strong>, already paid.
            </li>
            <li>Prepare it for the chosen delivery or collection slot.</li>
            <li>
              Click <strong className="text-navy">Mark complete</strong> once it has been collected or delivered. This only
              changes the order status; it does not capture or charge money.
            </li>
          </ol>
          <p>
            <strong className="text-navy">Order emails and print-outs.</strong> New-order staff emails include a one-page
            PDF packing slip with a left hole-punch gutter. The browser <strong className="text-navy">Print slip</strong>{" "}
            action uses the same clean format: logo and address at the top, readable spacing, and a left margin for a
            ring binder.
          </p>
          <p>
            <strong className="text-navy">Weights and prices.</strong> For now, the customer pays the price shown for
            the weight they chose. Any small difference after weighing is ignored.
          </p>
          <p>
            <strong className="text-navy">Refunds and cancellations.</strong> An owner or super-admin can refund from the
            order card. Choose the amount, type the order number to confirm, and the system sends the refund through
            Pay360, records it against the WooCommerce order, and emails both the customer and the staff notification
            addresses. Refunds fail safely if the amount is too high or Pay360 rejects the refund.
          </p>
          <p>
            <strong className="text-navy">Payment mode.</strong> On the <strong className="text-navy">Products</strong>{" "}
            page, under <strong className="text-navy">Payment mode</strong>, the{" "}
            <strong className="text-navy">Live payments</strong> box is off for sandbox (Pay360&apos;s test system, test
            cards only, no real money) and on for live (real cards, real money). Press{" "}
            <strong className="text-navy">Save changes</strong> after changing it. It starts off, so nothing takes real
            money until you tick it and confirm. While it is off, checkout shows a &quot;Sandbox mode&quot; notice above
            the card form.
          </p>
          <p>
            Nothing is held any more, so the <strong className="text-navy">Awaiting capture</strong> section is switched
            off on the Orders page. If an old held order ever needs capturing, ask for the section to be switched back on.
          </p>
        </Section>
      </Group>

      <Group label="Christmas">
        <Section icon={Snowflake} title="Switching Christmas on, step by step" blurb="Before, during and after.">
          <DateRuleNote />
          <h3 className="pt-1 font-medium text-navy">1. Before you switch it on</h3>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              In {source.name}, open <strong className="text-navy">{source.productsTable}</strong> and fill in{" "}
              <code className="text-[0.9em]">Christmas price</code> for every product that costs more at Christmas.
              A blank cell means the normal price is charged.
            </li>
            <li>
              Set <code className="text-[0.9em]">Excluded from Christmas?</code> to{" "}
              <code className="text-[0.9em]">Excluded</code> on anything that can&apos;t be held until December.
            </li>
            <li>
              Check <code className="text-[0.9em]">Stock</code> and <code className="text-[0.9em]">status</code> are
              right (<code className="text-[0.9em]">publish</code> is live, <code className="text-[0.9em]">draft</code> is hidden).
            </li>
            <li>
              Go to <strong className="text-navy">Delivery slots</strong>, click{" "}
              <strong className="text-navy">Choose days</strong> and pick the Christmas delivery and collection days, then{" "}
              <strong className="text-navy">Save changes</strong>. You pick them again each year, and Christmas ordering is
              not offered until at least one day is picked.
            </li>
            <li>
              Edits in Airtable go live on their own within a few seconds. If you want to be sure, the{" "}
              <strong className="text-navy">Sync now</strong> button on the <strong className="text-navy">Products</strong>{" "}
              page re-sends everything and should report no errors.
            </li>
            <li>
              Size products (whole salmon, lobsters, halibut, turbot, dressed crab) have their Christmas price on each
              size: open <strong className="text-navy">{source.variationsTable}</strong> and fill in{" "}
              <code className="text-[0.9em]">Christmas price</code> on the sizes that cost more. Blank means the size
              keeps its normal price. An optional <code className="text-[0.9em]">Christmas deposit</code> per size works the
              same way, falling back to the product&apos;s deposit.
            </li>
            <li>Place one test order and check the confirmation email arrives and the order shows in Orders.</li>
          </ol>

          <h3 className="pt-1 font-medium text-navy">2. Switching it on</h3>
          <p>
            On the <strong className="text-navy">Products</strong> page, under Christmas ordering, turn the switch on
            and click <strong className="text-navy">Save changes</strong>. It takes effect straight away on the live
            site, with no redeploy. It goes on the day you flip it, or on the first day you have set for Christmas orders if that is
            later, and it stops after the last order day you set.
          </p>
          <p>
            Customers can then choose a Christmas order in the basket or at checkout. The days they can book are the{" "}
            <strong className="text-navy">Christmas days you pick</strong> on the Delivery slots page (click{" "}
            <strong className="text-navy">Choose days</strong>). Nothing is picked for you, and until some days are picked
            Christmas ordering is not offered. The booked date decides: any picked day is a Christmas order with Christmas
            prices, and any other date is a normal order. A standard order never lists the Christmas days, and a Christmas
            order lists only them. A basket containing an excluded product can&apos;t be booked
            for a Christmas date, and the customer is told which item to remove.
          </p>

          <h3 className="pt-1 font-medium text-navy">3. What happens to a Christmas order</h3>
          <ol className="list-decimal space-y-2 pl-5">
            <li>The customer pays the full total at checkout and gets a confirmation email.</li>
            <li>You get a new-order email.</li>
            <li>
              The order appears under <strong className="text-navy">Orders</strong> as already paid, with a Christmas
              badge. There is nothing to capture.
            </li>
            <li>Prepare it for the chosen slot, then mark it complete.</li>
          </ol>

          <h3 className="pt-1 font-medium text-navy">4. Cancellations and refunds</h3>
          <p>
            To refund a Christmas order, use the <strong className="text-navy">Refund</strong> action on the order tile.
            An owner or super-admin can refund the full or a partial amount; both the customer and the staff notification addresses receive confirmation by email.
          </p>

          <h3 className="pt-1 font-medium text-navy">5. Switching it off</h3>
          <p>
            Turn the switch off on the Products page at any time. It also switches itself off after the last order day you set, when
            online ordering closes (see Opening, closing and reopening for Christmas).
          </p>
        </Section>

        <Section icon={Gift} title="Christmas pre-orders" blurb="How a Christmas order is paid and chosen.">
          <DateRuleNote />
          <p>
            By default, Christmas pre-orders are <strong className="text-navy">charged in full at checkout</strong>, the
            fixed Christmas prices make the total exact, so the order is authorised and captured immediately, just like a
            normal &quot;pay now&quot; order. No hold, no capture queue, no refund, the order moves straight to
            processing and appears under Orders to Processing.
          </p>
          <p>
            A <strong className="text-navy">legacy deposit/part-payment</strong> option is kept behind a feature flag on
            the Products page if the shop ever wants to switch back. When that flag is on, the card is only verified at
            checkout (no hold), a daily automated job places the real hold 5 days before the slot, and staff capture it
            on the day. An optional deposit can be taken upfront, with only the remaining balance held for later. The flag
            is off by default, the full-upfront model above is what runs.
          </p>
          <p>
            Almost every product can be pre-ordered for Christmas by default. A few can be marked as excluded (see the
            product sync). Customers choose Standard or Christmas in the basket (checkout shows the same choice) and are asked to confirm when they
            switch between the two, because it changes the prices and the days. The
            basket, mini-cart and checkout all show the Christmas price once they pick Christmas. While Christmas ordering
            is on, a product that has a Christmas price also shows it in grey beside the normal price on its page. Either
            way the booked date has the final say: one of the Christmas days you picked is always a Christmas order and any other date never is. If the basket has an excluded
            item, Christmas is blocked with a message telling them to remove it.
          </p>
          <p>
            The Christmas on/off switch and per-product Christmas prices are managed on the{" "}
            <strong className="text-navy">Products</strong> page, alongside the product sync. Both take effect
            immediately, no redeploy needed.
          </p>
        </Section>

        <Section icon={ShoppingBasket} title="Christmas buying list" blurb="What to buy for the Christmas orders already taken.">
          <p>
            The <strong className="text-navy">Christmas Buying</strong> page lists the fish and prepared items still needed for unfulfilled Christmas orders. It combines paid Christmas orders that are being prepared and Christmas orders awaiting capture; completed orders are excluded.
          </p>
          <p>
            Lines are grouped by product, preparation and selected size or option, so you can take the list to suppliers.
            It shows units, estimated kilograms where order data includes them, order value and the contributing order
            numbers. Estimated weight is based on the customer&apos;s selected weight multiplied by quantity, so use units
            as the reliable figure.
          </p>
          <p>
            This is a buying report, not an inventory count. It does not decrement Product stock or Airtable. Final
            purchasing quantities should still account for whole-fish yields, wastage and supplier minimum or pack sizes.
          </p>
        </Section>

        <Section icon={CalendarOff} title="Opening, closing and reopening for Christmas" blurb="You set the dates, there are no defaults.">
          <p>
            Three dates are set on the <strong className="text-navy">Products</strong> page, each with a calendar. Nothing
            is filled in for you, so set them each year:
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              <strong className="text-navy">First day for Christmas orders:</strong> Christmas ordering shows from this day,
              as long as the Christmas switch is on. Leave it blank and it shows as soon as the switch is on.
            </li>
            <li>
              <strong className="text-navy">Last day for Christmas orders:</strong> any date up to 24 December. Online
              ordering stops after it. The date shows in the banner, on the homepage, on product pages, at checkout and in
              order emails. Leave it blank and ordering never closes for Christmas.
            </li>
            <li>
              <strong className="text-navy">Reopening after Christmas:</strong> a date in January. After a last order day,
              the shop stays closed until this date, so always set it. Orders can&apos;t be placed before it.
            </li>
          </ol>
          <p>
            While ordering is closed the website shows a banner explaining why, add to basket and checkout are blocked, and
            the order system refuses anything that slips through. Click <strong className="text-navy">Save changes</strong>{" "}
            and it applies straight away. Christmas ordering can never show before October or after Christmas Eve, and a
            date saved for one year is ignored the next, so last year&apos;s dates can&apos;t linger.
          </p>
        </Section>
      </Group>

      <Group label="Site settings">
        <Section icon={MessageSquareText} title="Messages & hours" blurb="Contact messages, test orders and opening hours.">
          <p>
            The <strong className="text-navy">Messages & hours</strong> page brings together three things:
          </p>
          <ol className="list-decimal space-y-2 pl-5 mt-3">
            <li>
              <strong className="text-navy">Contact messages</strong> — every message sent through the contact form on the website appears here. Each message shows the sender&apos;s name, email, the message itself, when it arrived, and whether it has been read. The form also includes a <strong className="text-navy">marketing opt-in checkbox</strong> so customers can choose to receive marketing emails — this is recorded with each message. Click the <strong className="text-navy">Mark read</strong> button to clear the unread badge, or <strong className="text-navy">Delete</strong> to remove it. Messages are also emailed to the notification addresses you set.
            </li>
            <li>
              <strong className="text-navy">Test orders</strong> — tick this to add a <strong className="text-navy">TEST ORDER</strong> banner to every order email and the WooCommerce order notes. Use it when you are placing test orders to make sure the flow works. Leave it off for real trading. It has no effect on payments; payments are controlled by the <strong className="text-navy">Live payments</strong> switch on the Products page.
            </li>
            <li>
              <strong className="text-navy">Opening hours</strong> — edit the shop&apos;s opening hours for each day. These are shown on the website footer, the Contact page and in order confirmation emails. Changes save straight away.
            </li>
          </ol>
          <p className="mt-3">
            The <strong className="text-navy">Notification emails</strong> field at the bottom sets where contact-form messages and new-order alerts are sent. Enter one or more addresses separated by commas. The website also uses this for any future automated alerts.
          </p>
        </Section>
      </Group>

      <Group label="Products">
        <Section icon={RefreshCw} title="Product sync" blurb="Edit in Airtable, it updates the shop by itself.">
          <p>
            Product details (title, price, stock, status, description, tag, preparation, origin, sustainability, storage,
            Christmas price, Christmas deposit) can be edited in the{" "}
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-navy underline hover:text-lobster">
              {source.name}
            </a>{" "}
            rather than logging into WordPress. A change goes live on the shop within a few seconds of you editing the
            row, with no button to press. The <strong className="text-navy">Sync now</strong> button on the{" "}
            <strong className="text-navy">Products</strong> page pulls the whole &quot;{source.productsTable}&quot; table
            and is still there as a backup.
          </p>
          <p>
            This works through an Airtable automation on each table, which tells the shop which row changed. If a change
            does not appear, open <strong className="text-navy">Automations</strong> in Airtable and check{" "}
            <strong className="text-navy">History</strong> for an error, such as a missing photo or a price that is not a
            number: errors show there, not on the row. The sync only goes one way, from Airtable to the shop. Editing a
            product in WordPress does not change Airtable.
          </p>
          <p>
            A row with a <code className="text-[0.9em]">product_id</code> updates that product. A row without one is a
            new product and is added to the shop, as long as it has a title, a price (or sizes), a category and a photo.
            Rows with malformed data (e.g. a non-numeric price, an invalid status) are skipped and reported as errors
            rather than silently applied. The sync also refreshes the site&apos;s product cache automatically, so
            changes show up on the shop straight away rather than waiting for the normal cache window.
          </p>
          <p>
            <strong className="text-navy">Weight/size-tiered products</strong> (Salmon Whole, Lobster Cooked,
            Lobster Live, Halibut Steaks, Turbot, Crab | Dressed) don&apos;t have a single price, each size is a
            separate WooCommerce variation. These live in the{" "}
            <strong className="text-navy">&quot;{source.variationsTable}&quot;</strong> table instead, matched by{" "}
            <code className="text-[0.9em]">variation_id</code> (not <code className="text-[0.9em]">product_id</code>).
            Sync now pulls both tables in one go. A size row with no <code className="text-[0.9em]">variation_id</code>{" "}
            is a new size and is added to its product. Each size can also have its own{" "}
            <code className="text-[0.9em]">Christmas price</code> and <code className="text-[0.9em]">Christmas deposit</code>.
          </p>
          <p>
            <strong className="text-navy">Product photo labels.</strong> The coloured label shown over a product photo
            comes from the lowercase <code className="text-[0.9em]">tag</code> field in Airtable. Change the text there
            (for example <code className="text-[0.9em]">Wild Caught</code>) and sync to update it. Clear the field and sync
            to remove the label. Tags are free text, so you can add a new label when needed.
          </p>
        </Section>
      </Group>
    </div>
  );
}
