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
