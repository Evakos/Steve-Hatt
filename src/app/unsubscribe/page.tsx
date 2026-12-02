import Link from "next/link";
import { unsubscribeMarketingContact } from "@/lib/marketing-list";

export const dynamic = "force-dynamic";

/** Public unsubscribe page for marketing emails: /unsubscribe?email=... removes the address from
 * the marketing list and suppresses it so it's never re-added. */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const email = (await searchParams).email ?? "";
  let ok = false;
  if (email) {
    try {
      ok = await unsubscribeMarketingContact(email);
    } catch {
      ok = false;
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-6 py-24">
      <div className="w-full max-w-md border border-border bg-white p-8 text-center shadow-sm" style={{ borderRadius: "10px" }}>
        <h1 className="font-serif text-2xl font-bold text-navy">Unsubscribed</h1>
        {ok ? (
          <p className="mt-3 text-sm leading-relaxed text-text-light">
            You&apos;ve been removed from our marketing list and won&apos;t receive any more marketing emails from Steve Hatt
            Fishmongers. Order and delivery emails will still reach you.
          </p>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-text-light">
            We couldn&apos;t process that unsubscribe link. Please reply to the marketing email or call the shop and we&apos;ll
            remove you straight away.
          </p>
        )}
        <Link
          href="/"
          className="mt-6 inline-block bg-navy px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy/90"
          style={{ borderRadius: "6px" }}
        >
          Back to the shop
        </Link>
      </div>
    </main>
  );
}
