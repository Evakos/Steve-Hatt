import "server-only";
import { kv } from "@vercel/kv";

const KEY = "marketing:contacts";

export interface MarketingContact {
  email: string;
  source: string;
  optedInAt: string;
}

/** Adds an opted-in email to the shop's marketing list (deduped, most-recent first). Best-effort:
 * callers should not let a KV failure stop an order going through. */
export async function addMarketingContact(email: string, source: string): Promise<void> {
  const normalised = email.trim().toLowerCase();
  if (!normalised) return;
  const list = (await kv.get<MarketingContact[]>(KEY)) ?? [];
  if (list.some((c) => c.email === normalised)) return;
  list.unshift({ email: normalised, source, optedInAt: new Date().toISOString() });
  await kv.set(KEY, list.slice(0, 5000));
}

export async function getMarketingContacts(): Promise<MarketingContact[]> {
  return (await kv.get<MarketingContact[]>(KEY)) ?? [];
}

/** Bulk-adds emails to the marketing list in a single write (deduped, normalised). Returns how
 * many were newly added. Used to opt in the existing customer base in one go. */
export async function importMarketingContacts(emails: string[], source: string): Promise<number> {
  const list = (await kv.get<MarketingContact[]>(KEY)) ?? [];
  const seen = new Set(list.map((c) => c.email));
  const now = new Date().toISOString();
  let added = 0;
  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    list.unshift({ email, source, optedInAt: now });
    added += 1;
  }
  if (added > 0) await kv.set(KEY, list.slice(0, 5000));
  return added;
}
