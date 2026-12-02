import "server-only";
import { kv } from "@vercel/kv";

const KEY = "marketing:contacts";
const SUPPRESSED_KEY = "marketing:suppressed";

export interface MarketingContact {
  email: string;
  source: string;
  optedInAt: string;
}

/** Emails that have unsubscribed. These are never added back to the marketing list. */
export async function getSuppressedEmails(): Promise<string[]> {
  return (await kv.get<string[]>(SUPPRESSED_KEY)) ?? [];
}

/** Adds an opted-in email to the shop's marketing list (deduped, most-recent first). Best-effort:
 * callers should not let a KV failure stop an order going through. Suppressed (unsubscribed)
 * addresses are ignored. */
export async function addMarketingContact(email: string, source: string): Promise<void> {
  const normalised = email.trim().toLowerCase();
  if (!normalised) return;
  if ((await getSuppressedEmails()).includes(normalised)) return;
  const list = (await kv.get<MarketingContact[]>(KEY)) ?? [];
  if (list.some((c) => c.email === normalised)) return;
  list.unshift({ email: normalised, source, optedInAt: new Date().toISOString() });
  await kv.set(KEY, list.slice(0, 5000));
}

export async function getMarketingContacts(): Promise<MarketingContact[]> {
  return (await kv.get<MarketingContact[]>(KEY)) ?? [];
}

/** Bulk-adds emails to the marketing list in a single write (deduped, normalised, skipping
 * suppressed addresses). Returns how many were newly added. */
export async function importMarketingContacts(emails: string[], source: string): Promise<number> {
  const list = (await kv.get<MarketingContact[]>(KEY)) ?? [];
  const seen = new Set(list.map((c) => c.email));
  const suppressed = new Set(await getSuppressedEmails());
  const now = new Date().toISOString();
  let added = 0;
  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!email || seen.has(email) || suppressed.has(email)) continue;
    seen.add(email);
    list.unshift({ email, source, optedInAt: now });
    added += 1;
  }
  if (added > 0) await kv.set(KEY, list.slice(0, 5000));
  return added;
}

/** Unsubscribes an email: removes it from the active list and records it as suppressed so it is
 * never re-added (soft opt-in opt-out). Returns true if the address was handled. */
export async function unsubscribeMarketingContact(email: string): Promise<boolean> {
  const normalised = email.trim().toLowerCase();
  if (!normalised) return false;

  const suppressed = (await kv.get<string[]>(SUPPRESSED_KEY)) ?? [];
  if (!suppressed.includes(normalised)) {
    suppressed.push(normalised);
    await kv.set(SUPPRESSED_KEY, suppressed);
  }

  const list = (await kv.get<MarketingContact[]>(KEY)) ?? [];
  const next = list.filter((c) => c.email !== normalised);
  if (next.length !== list.length) await kv.set(KEY, next);

  return true;
}
