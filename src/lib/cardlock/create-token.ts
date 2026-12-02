/**
 * CardLock tokenisation (browser). Exchanges PAN + CVV for a single-use Pay360 CardLock token
 * (`TT_…`) so card details never reach our server. Docs:
 * https://docs.accesspaysuite.com/cards/your-payment-page/advanced-features/cardlock
 *
 * Groundwork only: not called by the live checkout yet. Enable with
 * NEXT_PUBLIC_CARDSTREAM_CARDLOCK_ENABLED=true once the server side is wired and sandbox-tested.
 *
 * Contract: POST {host}/cardlock/createToken  { publishableId, pan, cvv? } -> { token, status, message }
 * - No Authorization header; the publishableId identifies the account (safe on a customer device).
 * - status "S00" means a token was created; anything else means no token.
 * - token is single-use and valid ~20 minutes; re-tokenise if payment is retried.
 */

export const PAY360_CARDLOCK_SANDBOX_HOST = "https://api.mite.pay360.com";
export const PAY360_CARDLOCK_LIVE_HOST = "https://api.pay360.com";

export function cardLockHost(sandbox: boolean): string {
  return sandbox ? PAY360_CARDLOCK_SANDBOX_HOST : PAY360_CARDLOCK_LIVE_HOST;
}

export type CardLockResult = { ok: true; token: string } | { ok: false; code: string; message: string };

export async function createCardLockToken(input: {
  publishableId: string;
  host: string;
  pan: string;
  cvv?: string;
  timeoutMs?: number;
}): Promise<CardLockResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 5000);

  try {
    const res = await fetch(`${input.host}/cardlock/createToken`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Never log or persist `pan`/`cvv`.
      body: JSON.stringify({
        publishableId: input.publishableId,
        pan: input.pan,
        ...(input.cvv ? { cvv: input.cvv } : {}),
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as { token?: string; status?: string; message?: string };

    if (res.ok && data.status === "S00" && data.token) {
      return { ok: true, token: data.token };
    }
    return { ok: false, code: data.status ?? String(res.status), message: data.message ?? "Card tokenisation failed" };
  } catch {
    return { ok: false, code: "network", message: "Could not reach the payment service. Please try again." };
  } finally {
    clearTimeout(timer);
  }
}

/** Whether CardLock is switched on for this build. Off by default so the live checkout is unchanged. */
export function cardLockEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CARDSTREAM_CARDLOCK_ENABLED === "true";
}

/** The publishable ID for CardLock (safe to expose; identifies the account only). */
export function cardLockPublishableId(): string {
  return process.env.NEXT_PUBLIC_CARDSTREAM_CARDLOCK_ID ?? "";
}
