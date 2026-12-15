import "server-only";
import { kv } from "@vercel/kv";

const key = (email: string) => `admin:orders-last-seen:${email.toLowerCase()}`;

/** When this admin last viewed the Orders page, in epoch ms. Null when never recorded. */
export async function getOrdersLastSeen(email: string): Promise<number | null> {
  try {
    const value = await kv.get<number | string>(key(email));
    const n = typeof value === "number" ? value : value ? Number(value) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Record that the admin has viewed the Orders page right now. */
export async function markOrdersSeen(email: string): Promise<void> {
  try {
    await kv.set(key(email), Date.now());
  } catch {
    // KV unavailable (e.g. local dev without a database) - the badge just falls back to today.
  }
}
