/**
 * Products that are temporarily unavailable because they're out of season. They stay in the shop
 * (so customers can see them) but show an "Out of Season" sticker and can't be added to an order.
 * Edit this list as the seasons change. Keyed by WooCommerce product slug.
 */
export const OUT_OF_SEASON_SLUGS = new Set<string>(["mackerel"]);

export function isOutOfSeason(slug?: string | null): boolean {
  return Boolean(slug) && OUT_OF_SEASON_SLUGS.has(slug as string);
}
