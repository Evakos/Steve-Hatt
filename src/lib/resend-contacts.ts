import "server-only";
import { Resend } from "resend";
import { getServerEnv } from "@/lib/env";

let cached: Resend | null = null;
function resend() {
  if (!cached) cached = new Resend(getServerEnv().RESEND_MARKETING_API_KEY ?? "");
  return cached;
}

/**
 * Adds a contact to the shop's Resend audience (the marketing list). Best-effort: ignores
 * duplicates and missing config so it never blocks a checkout or an import. Resend Broadcasts
 * then handle unsubscribe/suppression automatically.
 */
export async function addResendContact(email: string, opts?: { firstName?: string; lastName?: string }): Promise<void> {
  const env = getServerEnv();
  if (!env.RESEND_MARKETING_API_KEY || !env.RESEND_AUDIENCE_ID) return;

  const normalised = email.trim().toLowerCase();
  if (!normalised) return;

  try {
    await resend().contacts.create({
      audienceId: env.RESEND_AUDIENCE_ID,
      email: normalised,
      ...(opts?.firstName ? { firstName: opts.firstName } : {}),
      ...(opts?.lastName ? { lastName: opts.lastName } : {}),
    });
  } catch {
    // Existing contact or transient error - ignore.
  }
}

export interface ResendContactRow {
  email: string;
  firstName?: string;
  lastName?: string;
  createdAt?: string;
  unsubscribed: boolean;
}

/** Lists every contact in the shop's Resend audience (paginated). */
export async function getResendContacts(): Promise<ResendContactRow[]> {
  const env = getServerEnv();
  if (!env.RESEND_MARKETING_API_KEY || !env.RESEND_AUDIENCE_ID) return [];

  const rows: ResendContactRow[] = [];
  let after: string | undefined;

  for (let page = 0; page < 50; page++) {
    const res = await resend().contacts.list({
      audienceId: env.RESEND_AUDIENCE_ID,
      limit: 100,
      ...(after ? { after } : {}),
    });
    const data = res.data?.data ?? [];
    for (const c of data) {
      rows.push({
        email: c.email,
        firstName: c.first_name ?? undefined,
        lastName: c.last_name ?? undefined,
        createdAt: c.created_at ?? undefined,
        unsubscribed: Boolean(c.unsubscribed),
      });
    }
    if (!res.data?.has_more || data.length === 0) break;
    after = data[data.length - 1]?.id;
    if (!after) break;
  }

  return rows;
}
