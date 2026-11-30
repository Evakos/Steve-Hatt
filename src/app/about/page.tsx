import Image from "next/image";
import Link from "next/link";
import Header from "@/components/header";
import AnnouncementBanner from "@/components/announcement-banner";
import Footer from "@/components/footer";
import InnerPageHero from "@/components/inner-page-hero";

export const metadata = {
  title: "About | Steve Hatt Fishmongers",
  description: "Setting standards since 1895, the story of Steve Hatt Fishmongers, Islington's local fish shop.",
};

export default function AboutPage() {
  return (
    <main className="flex flex-1 flex-col">
      <AnnouncementBanner />
      <Header />

      <InnerPageHero
        minHeight={300}
        eyebrow="About"
        title="Setting Standards Since 1895"
        subtitle="Serving the Local Community"
      />

      {/* Story cards - sit below the hero, not over it */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-6 pt-12 pb-16 md:pt-16">
          {(() => {
            const cards = [
              {
                image: "/heritage-shop-front.jpg",
                alt: "The Steve Hatt shop front today at 88 Essex Road",
                eyebrow: "Our story",
                title: "130 Years in Islington",
                body: (
                  <>
                    <strong className="text-navy">For over 130 years</strong>, our fish shop has been an integral
                    part of the Islington community. Things have changed a bit over the years, but we&apos;re just
                    as committed to providing the freshest, high-quality fish to our customers whilst adhering to
                    strong ethical guidelines as we ever were.
                  </>
                ),
                tag: "Our Heritage",
              },
              {
                image: "/heritage-team.jpg",
                alt: "The Steve Hatt team at work",
                eyebrow: "Our team",
                title: "A Family Business",
                body: "Behind the counter is a small team of experienced fishmongers who know their fish inside and out, many of whom have been part of the shop for years. It's their knowledge, built up over decades of early mornings and market runs, that means every piece of fish is handled with the care it deserves.",
                tag: "Meet the Team",
              },
              {
                image: "/hero-shop-floor.jpg",
                alt: "Inside the Steve Hatt shop, showing the stainless steel counters and refrigeration",
                eyebrow: "Our shop",
                title: "Designed for Excellence",
                body: "Ever wondered why our shop doesn't smell a bit \"fishy\" like other fishmongers do? It's because we're designed not to. When our building burnt down in 2007, we were able to design the perfect environment for storing and selling fish from the ground up, from drainage below ground, to airflow above ground, with controllable airflow, purpose-built stainless steel counters and optimum refrigeration.",
                tag: "Our Shop",
              },
              {
                placeholder: true,
                eyebrow: "Adapted for change",
                title: "130 Years Isn't By Chance",
                body: "Working in the fish industry means fighting the current, only the strongest survive. For us, that comes down to a passion for what we do and a willingness to adapt: from a corner shop on Essex Road to an online fishmonger delivering across Islington, the same fish and the same standards, just more convenient.",
                tag: "Order Online",
                href: "/shop",
              },
            ];

            const renderCard = (card: (typeof cards)[number], imageHeight: string, sizes: string) => (
              <div key={card.title} className="flex flex-col overflow-hidden bg-card shadow-sm" style={{ borderRadius: "8px" }}>
                {"image" in card && card.image && (
                  <div className={`relative ${imageHeight} overflow-hidden`}>
                    <Image src={card.image} alt={card.alt ?? ""} fill sizes={sizes} className="object-cover" />
                  </div>
                )}
                {"placeholder" in card && (
                  <div className={`flex ${imageHeight} items-center justify-center bg-sand`}>
                    <span className="text-xs tracking-widest text-text-light uppercase">Image coming soon</span>
                  </div>
                )}
                <div className="flex flex-1 flex-col p-6">
                  <p className="eyebrow text-text-light">{card.eyebrow}</p>
                  <h2 className="mt-3 font-serif text-2xl leading-tight font-bold text-navy">{card.title}</h2>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-text-light">{card.body}</p>
                  {card.href ? (
                    <Link
                      href={card.href}
                      className="mt-4 inline-block self-start border border-navy/30 px-4 py-2 text-xs font-medium tracking-widest text-navy uppercase transition-colors hover:bg-navy/5"
                      style={{ borderRadius: "6px" }}
                    >
                      {card.tag}
                    </Link>
                  ) : null}
                </div>
              </div>
            );

            // The lead card is split, photo beside the text, so neither is stretched across the full
            // width (a very wide, short photo and a line of text over 1000px long read badly).
            const renderFeature = (card: (typeof cards)[number]) => (
              <div className="grid overflow-hidden bg-card shadow-sm md:grid-cols-[0.8fr_1fr]" style={{ borderRadius: "8px" }}>
                <div className="relative h-64 overflow-hidden md:h-auto md:min-h-[22rem]">
                  {/* Anchored to the right and nudged larger, so the left edge of the shop-front photo
                      (the car parked down the passage) falls outside the frame. */}
                  {"image" in card && card.image && (
                    <Image
                      src={card.image}
                      alt={card.alt ?? ""}
                      fill
                      sizes="(max-width: 768px) 100vw, 45vw"
                      className="object-cover object-right"
                      style={{ transform: "scale(1.14)", transformOrigin: "right center" }}
                    />
                  )}
                </div>
                <div className="flex flex-col justify-center p-8 md:p-12">
                  <p className="eyebrow text-text-light">{card.eyebrow}</p>
                  <h2 className="mt-3 font-serif text-3xl leading-tight font-bold text-navy md:text-4xl">{card.title}</h2>
                  <p className="mt-4 text-base leading-relaxed text-text-light md:text-lg">{card.body}</p>
                  <span
                    className="mt-6 inline-block self-start border border-navy/30 px-4 py-2 text-xs font-medium tracking-widest text-navy uppercase"
                    style={{ borderRadius: "3px" }}
                  >
                    {card.tag}
                  </span>
                </div>
              </div>
            );

            const [first, ...rest] = cards;

            return (
              <div className="space-y-8">
                {renderFeature(first)}
                <div className="grid gap-8 md:grid-cols-3">{rest.map((card) => renderCard(card, "h-56", "(max-width: 768px) 100vw, 33vw"))}</div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Building history - understated editorial band */}
      <section className="border-t border-border bg-cream">
        <div className="mx-auto max-w-6xl px-6 py-14 md:py-16">
          <div className="grid gap-10 md:grid-cols-[0.85fr_1.15fr]">
            <div>
              <p className="eyebrow text-text-light">Our history</p>
              <h2 className="mt-3 font-serif text-3xl leading-tight font-bold text-navy">A building with a story</h2>
              <p className="mt-4 text-sm leading-relaxed text-text-light">
                88–89 Essex Road (spanning 88–90 Essex Road in Islington, London N1) is a historic 19th-century
                commercial terrace building best known as the home of Steve Hatt Fishmongers, a fourth-generation
                family fish shop established on the site in 1895.
              </p>
            </div>

            <div className="space-y-8">
              <div>
                <h3 className="font-serif text-lg font-semibold text-navy">19th-Century History &amp; Origins</h3>
                <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-relaxed text-text-light marker:text-navy/30">
                  <li>
                    <strong className="text-navy">Victorian shopfront establishment.</strong> In 1895, William Morris
                    opened the fishmonger shop at 88–90 Essex Road. The business remained in the family across four
                    generations—passing to Pamela Morris in 1920, Steve Hatt Sr. in 1951, and Steve Hatt Jr. in
                    1970—and continues to operate from the same premises today.
                  </li>
                  <li>
                    <strong className="text-navy">Urbanization of Lower Street.</strong> During the 18th and early
                    19th centuries, the southern stretch of Essex Road was known as Lower Street. Over the course of
                    the 19th century, Islington transformed from a rural village of dairy farms, inns, and open fields
                    into a dense urban neighborhood of terraced shops and housing.
                  </li>
                  <li>
                    <strong className="text-navy">Architectural context.</strong> Properties along this section of
                    Essex Road were typically built on narrow-fronted plots with ground-floor commercial shopfronts
                    and residential or storage floors above, reflecting the 19th-century commercial expansion of north
                    London.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-serif text-lg font-semibold text-navy">Local Streetscape in the 1800s</h3>
                <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-relaxed text-text-light marker:text-navy/30">
                  <li>
                    <strong className="text-navy">Nearby 19th-century landmarks.</strong> Just doors away at 84 Essex
                    Road stands The Half Moon (later The New Rose and The Alpaca), a Victorian corner pub documented as
                    early as 1824. Further along the road, historic establishments like The Old Queen&apos;s Head and
                    The King&apos;s Head underwent major 19th-century redevelopments.
                  </li>
                  <li>
                    <strong className="text-navy">Infrastructure &amp; transport.</strong> In 1861, the open New
                    River—which previously ran beneath Essex Road in a tunnel near Colebrooke Row—was piped underground
                    as the surrounding streets urbanized. By the turn of the century in 1904, the Great Northern and
                    City Railway opened Essex Road Station just south of the shop.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hours + visit */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <h3 className="mb-4 font-serif text-lg font-semibold text-navy">Opening Hours</h3>
              <div className="space-y-2 text-base text-text-light">
                <p>Tuesday - Saturday: 7am - 5pm</p>
                <p>Sunday: Closed</p>
                <p>Monday: Closed</p>
              </div>
            </div>
            <div>
              <h3 className="mb-4 font-serif text-lg font-semibold text-navy">Visit Us</h3>
              <p className="text-base text-text-light">
                <a href="https://maps.google.com/?q=88+Essex+Road,+Islington,+London+N1+8LU" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-navy">
                  88 Essex Road<br />Islington, London<br />N1 8LU
                </a>
              </p>
              <p className="mt-2 text-base text-text-light">
                <a href="tel:+442072263963" className="transition-colors hover:text-navy">020 7226 3963</a>
              </p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
