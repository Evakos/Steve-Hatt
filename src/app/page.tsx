import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { getAllProducts } from "@/lib/products";
import { isChristmasShopActive, getLastOrderLabel, getLastOrderDate, getChristmasDates, getDisabledSlots, getSlotsEnabled } from "@/lib/feature-flags";
import { formatClock, openingForDay, todayKey } from "@/lib/opening-hours";
import { christmasFulfilmentPhrase, fulfilmentAction, lastDaySentence } from "@/lib/christmas-fulfilment";
import { getUpcomingChristmasDates } from "@/lib/christmas-dates";
import { Truck, Fish, Scaling, Leaf, Anchor, Recycle, ShoppingBag, Search, Snowflake, CalendarDays, CreditCard, type LucideIcon } from "lucide-react";
import GoogleRating from "@/components/google-rating";
import { getGoogleReviewData } from "@/lib/google-reviews";
import Header from "@/components/header";
import PostcodeCheck from "@/components/postcode-check";
import AnnouncementBanner from "@/components/announcement-banner";
import Footer from "@/components/footer";
import HeroSlider from "@/components/hero-slider";
import ChristmasHeroSlide from "@/components/christmas-hero-slide";
import ChristmasOpeningHours from "@/components/christmas-opening-hours";
import ClosedShopPopup from "@/components/closed-shop-popup";
import { getOpeningHours } from "@/lib/site-settings";
import Reveal from "@/components/reveal";

const howItWorks = [
  { icon: <ShoppingBag className="h-5 w-5" />, step: "01", title: "Browse & Order", desc: "Our stock is updated daily based on what's come in fresh. Select your fish and approximate weight." },
  { icon: <Search className="h-5 w-5" />, step: "02", title: "Postcode Check", desc: "Enter your postcode. We deliver locally across Islington, or choose click & collect." },
  { icon: <Fish className="h-5 w-5" />, step: "03", title: "We Prepare", desc: "Your fishmonger fillets, trims and weighs your order. You only pay for what you receive." },
  { icon: <Truck className="h-5 w-5" />, step: "04", title: "Delivered Fresh", desc: "Next-day delivery to your door, or collect from Essex Road. Always fresh, never frozen." },
];

/** The products shown in the homepage Christmas pre-order grid: a curated shortlist of festive
 * favourites (smoked salmon, lobster, scallops, oysters, prawns, a whole salmon, dressed crab...)
 * in order of priority. Anything out of stock or opted out of Christmas is skipped automatically,
 * and the first CHRISTMAS_FEATURED_COUNT that remain are shown, so the grid is always full of
 * things a customer can actually order. Swap or reorder slugs here to change what's featured. */
const CHRISTMAS_FEATURED_SLUGS = [
  "smoked-salmon-gold-board",
  "smoked-salmon",
  "lobster-cooked",
  "lobster-live",
  "scallops",
  "oysters-carlingford",
  "king-prawns",
  "salmon-whole",
  "crab-dressed",
  "langoustine",
  "black-lumpfish-caviar",
];
const CHRISTMAS_FEATURED_COUNT = 8;

/** Fisher-Yates shuffle, then take the first n - used to rotate "Today's Catch" rather than
 * always showing the same fixed products. */
function pickRandom<T>(items: T[], n: number): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, n);
}

/** 22 becomes "22nd", 23 becomes "23rd", 24 becomes "24th". */
function ordinal(n: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]);
}

// How a Christmas order works, shown in the Christmas section while Christmas ordering is on.
// Images are switched off for now. Each step still carries an `icon` (and an optional `image`
// path) so the image panel can be put back on the cards later.
const CHRISTMAS_STEPS: { title: string; text: string; icon: LucideIcon; image?: string }[] = [
  { title: "Fill your basket", text: "Choose your Christmas fish and shellfish from the shop.", icon: ShoppingBag },
  { title: "Choose For Christmas", text: "At checkout, pick delivery or collection, then your date and time slot.", icon: CalendarDays },
  { title: "Pay in full", text: "You pay at checkout and get a confirmation email straight away, which confirms your delivery method.", icon: CreditCard },
  { title: "Prepared fresh", text: "Your fishmonger prepares your order for your chosen day.", icon: Fish },
];

export default async function Home() {
  const [products, christmasActive, googleReview, lastOrderLabel, lastOrderDate, christmasDates, openingHours, disabledSlots, slotsEnabled] = await Promise.all([
    getAllProducts(),
    isChristmasShopActive(),
    getGoogleReviewData(),
    getLastOrderLabel(),
    getLastOrderDate(),
    getChristmasDates(),
    getOpeningHours(),
    getDisabledSlots(),
    getSlotsEnabled(),
  ]);
  // What the Christmas days offer, from the settings: collection only once delivery is switched off on all of them.
  const fulfilment = christmasFulfilmentPhrase(christmasDates, disabledSlots);
  const todayOpening = openingForDay(todayKey(), openingHours.days);
  const lastOrderIsToday = !!lastOrderDate && lastOrderDate === todayKey();
  const lastDayNote = lastOrderIsToday
    ? todayOpening && !todayOpening.closed
      ? `Last online orders today until midnight. Our physical shop closes at ${formatClock(todayOpening.closes)}.`
      : "Last online orders today until midnight."
    : "";
  const lastDay = [lastDaySentence(lastOrderLabel), lastDayNote].filter(Boolean).join(" ");
  const todaysCatch = pickRandom(products, 6);
  // Curated festive picks for the Christmas section - only products whose slug is in the
  // shortlist above are shown (each still needs the christmas tag to be eligible to order).
  // Which products are featured is set in Airtable ("Featured at Christmas"). Until that has been
  // synced, the built-in shortlist is used, so the section is never empty.
  const flaggedFeatured = products.filter((p) => p.featuredFor?.includes("christmas"));
  const featuredRank = (slug: string) => {
    const i = CHRISTMAS_FEATURED_SLUGS.indexOf(slug);
    return i === -1 ? CHRISTMAS_FEATURED_SLUGS.length : i;
  };
  const christmasPool =
    flaggedFeatured.length > 0
      ? [...flaggedFeatured].sort((a, b) => featuredRank(a.slug) - featuredRank(b.slug))
      : CHRISTMAS_FEATURED_SLUGS.map((slug) => products.find((p) => p.slug === slug)).filter(
          (p): p is NonNullable<typeof p> => Boolean(p)
        );
  const christmasFeatured = christmasPool
    .filter((p) => p.stockStatus !== "outofstock" && !p.excludedFromChristmas)
    .slice(0, CHRISTMAS_FEATURED_COUNT);
  // Manual per-product Christmas pricing (set via the Products sheet's christmas_price column)
  // is the live mechanism - see src/lib/checkout/reprice.ts. Only mention it here if it's
  // actually in effect for at least one of the featured products.
  const anyChristmasPricing = christmasFeatured.some((p) => !!p.christmasPrice);
  // The Christmas dates come from the same rules as checkout (Tue-Sat, 20th-24th December), so the
  // wording is right every year without anyone editing it.
  const christmasDays = getUpcomingChristmasDates(new Date(), christmasDates).map((d) => d.getDate());
  const christmasWhen =
    christmasDays.length > 1
      ? `between ${ordinal(christmasDays[0])} and ${ordinal(christmasDays[christmasDays.length - 1])} December`
      : christmasDays.length === 1
        ? `on ${ordinal(christmasDays[0])} December`
        : "on the Christmas dates";

  return (
    <main className="flex flex-1 flex-col">
      {/* Always rendered: it checks the flag itself, showing the Christmas message while pre-orders
          run and the closure notice during the Christmas break (when christmasActive is false). */}
      <AnnouncementBanner />
      <ClosedShopPopup />
      <Header />

      {/* Hero - text overlaid on the photo, matching a traditional hero banner */}
      <section className="bg-white">
        <HeroSlider
          intervalMs={12000}
          slides={[
            // While Christmas ordering is on, its slide comes first.
            ...(christmasActive
              ? [<ChristmasHeroSlide
                  key="christmas"
                  when={christmasWhen}
                  fulfilment={fulfilment}
                  lastDay={lastDay}
                  proof={
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-6">
                      <GoogleRating data={googleReview} />
                      <span className="hidden h-4 w-px bg-white/30 sm:block" aria-hidden />
                      <a
                        href="https://www.timeout.com/london/shopping/steve-hatt"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-white/85 transition-colors hover:text-white"
                      >
                        <strong className="font-medium text-white">Time Out London:</strong> <em>&ldquo;...first class fresh fish&rdquo;</em>
                      </a>
                    </div>
                  }
                />]
              : []),
        <div key="main" className="relative bg-navy sm:min-h-[max(560px,62vh)] 2xl:min-h-[max(520px,56vh)]">
          <div
            className="absolute inset-y-0 right-0 w-full sm:w-[80%]"
            style={{
              WebkitMaskImage: "linear-gradient(115deg, transparent 0%, transparent 12%, black 40%, black 100%)",
              maskImage: "linear-gradient(115deg, transparent 0%, transparent 12%, black 40%, black 100%)",
            }}
          >
            <Image src="/hero-shop-floor.jpg" alt="A Steve Hatt fishmonger setting out fresh fish on ice" fill sizes="100vw" className="object-cover object-[65%_center]" priority />
            <div className="absolute inset-0 bg-navy/60 sm:bg-navy/40" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/20 to-transparent sm:from-navy/70 sm:via-transparent" />
          </div>
          <div className="relative flex sm:absolute sm:inset-0 sm:items-center">
            <div className="mx-auto w-full max-w-6xl px-6 py-9 sm:py-0">
              <div className="max-w-2xl">
                <p className="animate-fade-up mb-3 eyebrow text-white/80" style={{ animationDelay: "1600ms" }}>Est. 1895 · Essex Road, London</p>
                <h1 className="animate-fade-up font-serif text-4xl font-bold leading-[1.1] text-white sm:text-5xl md:text-5xl lg:text-5xl 2xl:text-6xl" style={{ animationDelay: "1690ms" }}>
                  From Sea, to Shop,<br className="hidden sm:block" /> to You.
                </h1>
                <p className="animate-fade-up mt-4 max-w-lg text-base leading-relaxed text-white/90 sm:mt-6 sm:text-lg" style={{ animationDelay: "1780ms" }}>
                  The <strong className="font-medium text-white">freshest fish from the British coastline</strong>, prepared by hand and delivered to your door. Order online for next-day local delivery or click &amp; collect.
                </p>
                <div className="animate-fade-up mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-6" style={{ animationDelay: "1870ms" }}>
                  <GoogleRating data={googleReview} />
                  <span className="hidden h-4 w-px bg-white/30 sm:block" aria-hidden />
                  <a
                    href="https://www.timeout.com/london/shopping/steve-hatt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-white/85 transition-colors hover:text-white"
                  >
                    <strong className="font-medium text-white">Time Out London:</strong> <em>&ldquo;...first class fresh fish&rdquo;</em>
                  </a>
                </div>
                <div className="animate-fade-up mt-4 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:items-center sm:gap-4" style={{ animationDelay: "1960ms" }}>
                  <a href="#shop" className="bg-lobster px-6 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-lobster/90" style={{ borderRadius: '6px' }}>
                    Shop Today&apos;s Catch
                  </a>
                  <a href="#how" className="border border-white/40 px-6 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-white/10" style={{ borderRadius: '6px' }}>
                    How It Works
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>,
          ]}
        />

        {/* Trust strip - full width, directly attached with no gap */}
        <div className="border-y border-white/25 bg-navy">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 py-2.5 sm:py-3">
            {[
              { icon: <Truck className="h-4 w-4" />, text: "Local delivery across Islington" },
              { icon: <Leaf className="h-4 w-4" />, text: "Sustainably sourced" },
              { icon: <Fish className="h-4 w-4" />, text: "Prepared to order" },
            ].map((item, i) => (
              <Fragment key={item.text}>
                {i > 0 && (
                  <span aria-hidden className="hidden text-white/30 sm:inline">
                    |
                  </span>
                )}
                <div className="flex items-center gap-2 text-sm tracking-wide text-white/70">
                  <span className="text-teal">{item.icon}</span>
                  {item.text}
                </div>
              </Fragment>
            ))}
          </div>
        </div>

        {/* Postcode check - compact vertical footprint */}
        <div className="bg-ocean-light">
          <div className="mx-auto max-w-6xl px-6 py-6">
            <Reveal>
            <div className="flex flex-col items-center gap-2 text-center md:flex-row md:text-left">
              <div className="flex-1">
                <h2 className="font-serif text-xl font-semibold text-navy">Check if we deliver to you</h2>
                <p className="mt-1 text-sm text-text-light">
                  Enter your postcode to see delivery options. Not in our zone? Click &amp; collect is always available.
                  <br />
                  <Link href="/account" className="font-medium text-navy underline">Sign In/Register</Link> for faster checkout.
                </p>
              </div>
              <div className="w-full max-w-xs md:w-auto">
                <PostcodeCheck />
              </div>
            </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Shop */}
      <section id="shop" className="bg-white">
        <div className="mx-auto max-w-6xl px-6 py-12 md:py-20">
          <Reveal>
          <div className="mb-10 flex items-end justify-between">
            <div>
              <p className="eyebrow text-text-light">Fresh today</p>
              <h2 className="mt-2 font-serif text-3xl font-bold text-navy">Today&apos;s Catch</h2>
            </div>
            <Link href="/shop" className="text-sm text-navy hover:underline">View all</Link>
          </div>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {todaysCatch.map((p, i) => (
              <Reveal key={p.slug} delay={Math.min(i, 5) * 70}>
              <Link href={`/shop/${p.slug}`} className="group block border border-border bg-card p-4 transition-all duration-300 hover:-translate-y-1 hover:border-navy/30 hover:shadow-lg" style={{ borderRadius: '5px' }}>
                <div className="relative mb-3 h-40 overflow-hidden bg-sand" style={{ borderRadius: '3px' }}>
                  <Image src={p.image} alt={p.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
                  <span className="absolute left-2 top-2 bg-lobster px-2 py-1 text-[10px] font-medium tracking-wide text-white uppercase" style={{ borderRadius: '2px' }}>{p.tag}</span>
                </div>
                <h3 className="font-serif text-lg font-semibold text-navy">{p.name}</h3>
                <p className="mt-1 min-h-[45px] text-sm text-text-light">{p.weight}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-base font-semibold text-navy">{p.priceLabel}</span>
                  <span className="bg-navy px-3 py-1.5 text-xs font-medium text-white transition-colors group-hover:bg-navy/90" style={{ borderRadius: '3px' }}>
                    View
                  </span>
                </div>
              </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      {/* No top padding: it follows Today's Catch on the same white background, whose bottom padding
          already gives the gap. Otherwise the two paddings add up to a double gap. */}
      <section id="how" className="bg-white">
        <div className="mx-auto max-w-6xl px-6 pt-0 pb-12 md:pb-20">
          <Reveal>
          <p className="eyebrow text-text-light">Simple & transparent</p>
          <h2 className="mt-2 mb-10 font-serif text-3xl font-bold text-navy">How It Works</h2>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-4">
            {howItWorks.map((item, i) => (
              <Reveal key={item.step} delay={Math.min(i, 3) * 70}>
              <div className="h-full border border-border bg-cream p-6 md:min-h-[13rem]" style={{ borderRadius: '5px' }}>
                <span className="font-serif text-2xl font-light text-lobster/40">{item.step}</span>
                <h3 className="mt-3 font-serif text-base font-semibold text-navy">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-light">{item.desc}</p>
              </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Story */}
      <section id="story" className="bg-sand">
        <div className="mx-auto max-w-6xl px-6 py-12 md:py-20">
          <div className="grid gap-12 md:grid-cols-2">
            <Reveal>
            <div>
              <p className="eyebrow text-text-light">Our heritage</p>
              <h2 className="mt-2 font-serif text-3xl font-bold text-navy">Local Since 1895</h2>
              <div className="mt-6 space-y-4 text-lg leading-relaxed text-text-light">
                <p>
                  For over 130 years, Steve Hatt has been the heart of Islington&apos;s food community. What started as a small fishmonger on Essex Road has grown into one of London&apos;s most respected sources of fresh seafood.
                </p>
                <p>
                  We believe in supporting a sustainable ecology by bringing the freshest fish from the British coastline to our community with the smallest possible ecological footprint. Every piece is <strong className="font-semibold text-navy">hand-selected, prepared to order</strong>, and delivered with the care you&apos;d expect from a family business.
                </p>
                <p>
                  Now you can order online and have the same quality delivered to your door, or collect from the shop. Same fish, same standards, more convenience.
                </p>
              </div>
              <Link
                href="/about"
                className="mt-8 inline-block bg-lobster px-6 py-3 text-sm font-medium text-white transition-all hover:-translate-y-px hover:bg-[#e2573b] hover:shadow-md active:translate-y-0"
                style={{ borderRadius: "6px" }}
              >
                Learn More
              </Link>
            </div>
            </Reveal>
            <Reveal delay={120}>
            <div
              className="relative aspect-square overflow-hidden bg-navy/5"
              style={{ borderRadius: "60% 40% 30% 70% / 60% 30% 70% 40%" }}
            >
              <Image src="/hero.svg" alt="Illustration of the fishing harbour" fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover object-[74%_center]" />
            </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Sustainability */}
      <section className="bg-navy">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <Reveal>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { icon: <Leaf className="h-6 w-6" />, title: "Sustainability", desc: "We source from responsible British fisheries, prioritising seasonal catches and sustainable methods." },
              { icon: <Anchor className="h-6 w-6" />, title: "Local Suppliers", desc: "Our relationships with coastal suppliers span decades. We know where every fish comes from." },
              { icon: <Recycle className="h-6 w-6" />, title: "Zero Waste", desc: "Every cut is prepared to order. No pre-packaging, no waste, no compromise on freshness." },
            ].map((item) => (
              <div key={item.title}>
                <span className="mb-2 block text-teal">{item.icon}</span>
                <h3 className="mb-1.5 font-serif text-lg font-semibold text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-white/60">{item.desc}</p>
              </div>
            ))}
          </div>
          </Reveal>
        </div>
      </section>

{/* Christmas pre-orders - only while Christmas ordering is active site-wide (see /admin/guide).
          Deliberately styled as a festive band distinct from every other section on the page: the
          announcement banner's beige (sand), snowflake accents, and a curated four-product
          grid of classic Christmas picks (see CHRISTMAS_FEATURED_SLUGS above). */}
        {christmasActive && (
          <>
            {/* Christmas Pre-Orders section - lighter bg-sand */}
            <section id="christmas" className="relative overflow-hidden bg-sand">
              <Snowflake className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 text-navy/5" />
              <Snowflake className="pointer-events-none absolute -bottom-14 -left-10 h-52 w-52 text-navy/5" />
              
              {/* Christmas pre-orders content - constrained width */}
              <div className="relative mx-auto max-w-6xl px-6 py-12 md:py-20">
                <Reveal>
                <div className="mb-10 text-center">
                  <p className="eyebrow text-text-light">Festive season</p>
                  <h2 className="mt-2 font-serif text-3xl font-bold text-navy md:text-4xl">Christmas Pre-Orders</h2>
                  <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-text-light md:text-lg">
                    Reserve your Christmas feast now. {fulfilmentAction(fulfilment, true)} {christmasWhen}. {lastDay}
                    <br />
                    Every order prepared fresh by your fishmonger.
                  </p>
                  {anyChristmasPricing && (
                    <p className="mx-auto mt-3 max-w-3xl text-sm text-text-light">
                      Some items have a different price for Christmas, reflecting higher market prices over the festive
                      period. Prices shown here are unaffected. This only applies once you choose to order for
                      Christmas at checkout.
                    </p>
                  )}
                </div>
                </Reveal>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {christmasFeatured.map((p, i) => (
                    <Reveal key={p.slug} delay={Math.min(i, 3) * 70}>
                    <Link href={`/shop/${p.slug}`} className="group block border border-border bg-card p-5 transition-all duration-300 hover:-translate-y-1 hover:border-navy/30 hover:shadow-lg" style={{ borderRadius: '5px' }}>
                      <div className="relative mb-3 h-32 overflow-hidden bg-sand" style={{ borderRadius: '3px' }}>
                        <Image src={p.image} alt={p.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-cover" />
                        <span className="absolute left-2 top-2 bg-lobster px-2 py-1 text-[10px] font-medium tracking-wide text-white uppercase" style={{ borderRadius: '2px' }}>{p.tag}</span>
                      </div>
                      <h3 className="truncate font-serif text-sm font-semibold text-navy" title={p.name}>{p.name}</h3>
                      <p className="mt-1 text-sm text-text-light">{p.weight}</p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-base font-semibold text-navy">{p.priceLabel}</span>
                        <span className="bg-lobster px-3 py-1.5 text-xs font-medium text-white transition-colors group-hover:bg-[#e2573b]" style={{ borderRadius: '3px' }}>
                          Pre-order
                        </span>
                      </div>
                      {p.preOrderDelivery && (
                        <p className="mt-2 text-[10px] text-teal">{p.preOrderDelivery}</p>
                      )}
                    </Link>
                    </Reveal>
                  ))}
                </div>

                <div className="mt-10 text-center">
                  <Link
                    href="/shop"
                    className="inline-block bg-navy px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-navy/90"
                    style={{ borderRadius: "6px" }}
                  >
                    Shop all
                  </Link>
                </div>
              </div>
            </section>

            {/* How a Christmas order works + Opening hours - darker bg-sand-dark */}
            <section className="relative overflow-hidden bg-sand-dark">
              <div className="relative mx-auto max-w-6xl px-6 py-12 md:py-20">
                {/* How a Christmas order works */}
                <Reveal>
                  <div className="mt-10">
                    <h3 className="mb-10 font-serif text-3xl font-bold text-navy">How a Christmas order works</h3>
                    {/* Same format as the How It Works section: four separate numbered cards */}
                    <ol className="grid gap-4 md:grid-cols-4">
                      {CHRISTMAS_STEPS.map((rawStep, i) => {
                        const step =
                          i === 1
                            ? { ...rawStep, text: `At checkout, ${fulfilment === "collection" ? "choose collection" : "pick delivery or collection"}, then your date${slotsEnabled ? " and time slot" : ""}.` }
                            : rawStep;
                        return (
                        <li
                          key={step.title}
                          className="h-full border border-border bg-card p-6 md:min-h-[13rem]"
                          style={{ borderRadius: "5px" }}
                        >
                          <span className="font-serif text-2xl font-light text-lobster/40">{String(i + 1).padStart(2, "0")}</span>
                          <h3 className="mt-3 font-serif text-base font-semibold text-navy">{step.title}</h3>
                          <p className="mt-2 text-sm leading-relaxed text-text-light">{step.text}</p>
                        </li>
                        );
                      })}
                    </ol>
                    <p className="mt-4 text-xs leading-relaxed text-text-light">
                      *A few items can&apos;t be ordered for Christmas dates. If one is in your basket, checkout will tell you
                      which to remove.
                    </p>
                  </div>
                </Reveal>
                
                {/* Full-width divider between sections */}
                <div className="border-t border-navy/10 my-10" />
                
                {/* Opening hours section */}
                <div className="">
                  <div className="mx-auto max-w-6xl">
                    <Reveal>
                      <ChristmasOpeningHours hours={openingHours} />
                    </Reveal>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

      <Footer />
    </main>
  );
}
