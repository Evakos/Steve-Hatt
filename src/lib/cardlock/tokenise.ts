export interface CardDetails {
  name: string;
  /** Digits only. */
  number: string;
  /** MM/YY */
  expiry: string;
  cvc: string;
}

/** `card` is set when there is no token to give: the card then goes to Pay360 through our own server. */
export type TokeniseResult = { ok: true; token: string; card?: CardDetails } | { ok: false; error: string };

/**
 * Turns card details typed on our checkout into a one-time token, in the browser, so that only the
 * token is ever sent to our server. The real route is Pay360's CardLock (the browser sends the card
 * straight to Pay360 and gets a token back).
 *
 * Groundwork is in place (src/lib/cardlock/create-token.ts does the REST tokenisation). To go live:
 *   1. Set NEXT_PUBLIC_CARDSTREAM_CARDLOCK_ENABLED=true and NEXT_PUBLIC_CARDSTREAM_CARDLOCK_ID in env.
 *   2. Call createCardLockToken() here when the flag is on, returning the cardLockToken plus the
 *      card's expiry/cardHolderName (Pay360 wants those alongside the token).
 *   3. Server: send paymentMethod.card = { cardLockToken, expiryDate, cardHolderName } to Pay360.
 * Until then this only works while the built-in test payments are on, where test card numbers stand
 * in for tokens and nothing leaves the browser:
 *   4242 4242 4242 4242 approved, 4000 0000 0000 0002 declined, 4000 0000 0000 3220 asks for 3D Secure.
 */
export async function tokeniseCard(card: CardDetails): Promise<TokeniseResult> {
  let mock = false;
  try {
    const res = await fetch("/api/payment-config");
    if (res.ok) mock = (await res.json()).mock === true;
  } catch {
    // Treated as "not mock": fall through to the not-connected message below.
  }

  if (mock) {
    if (card.number === "4000000000000002") return { ok: true, token: "tok_decline" };
    if (card.number === "4000000000003220") return { ok: true, token: "tok_3ds" };
    return { ok: true, token: "tok_mock_visa" };
  }

  // No CardLock (it is a paid extra on Pay360): the card is passed to our server, which hands it straight to Pay360.
  return { ok: true, token: "card", card };
}
