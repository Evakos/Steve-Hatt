import "server-only";
import { kv } from "@vercel/kv";

const KEY = "admin:last-login";

/** Records the last successful sign-in for an admin (best-effort; keyed by lowercased email/username). */
export async function recordAdminLogin(identity: string): Promise<void> {
  const email = identity.trim().toLowerCase();
  if (!email) return;
  try {
    const map = (await kv.get<Record<string, string>>(KEY)) ?? {};
    map[email] = new Date().toISOString();
    await kv.set(KEY, map);
  } catch {
    // best-effort
  }
}

export async function getAdminLastLogins(): Promise<Record<string, string>> {
  try {
    return (await kv.get<Record<string, string>>(KEY)) ?? {};
  } catch {
    return {};
  }
}
