import {
  getAllProducts as wooGetAllProducts,
  getProductBySlug as wooGetProductBySlug,
  getFeaturedProducts as wooGetFeaturedProducts,
} from "@/lib/woocommerce/products";

export interface SizeOption {
  label: string;
  price: number;
  /** WooCommerce variation id for this size, needed to reference it at checkout. */
  wooVariationId?: number;
  /** Christmas price for this size, only ever applied at checkout on a Christmas order. */
  christmasPrice?: number;
}

export type Product = {
  slug: string;
  name: string;
  category: string;
  /** Numeric base/"from" price. Use `priceLabel` for display. */
  price: number;
  /** Formatted display string, e.g. "From £45.00", "£3.00 each", "£35.90/kg". */
  priceLabel: string;
  pricePerKg: number;
  weight: string;
  image: string;
  tag: string;
  description: string;
  preparation: string[];
  origin: string;
  sustainability: string;
  storage: string;
  /** What each preparation option means (the tooltip text), keyed by option name, from the
   * "Preparation notes" column. Options missing here fall back to the built-in wording. */
  preparationNotes?: Record<string, string>;
  /** WooCommerce stock status - "instock" | "outofstock" | "onbackorder". Read from Woo and
   * written back from the sheet's "Stock" column; drives the "Sold out" treatment on the shop. */
  stockStatus?: "instock" | "outofstock" | "onbackorder";
  /** Marked "Out of season" in Airtable (stock is out, but it's seasonal - shows a banner). */
  outOfSeason?: boolean;
  /** Discrete size options with fixed prices, e.g. Small/Medium/Large lobster */
  sizeOptions?: SizeOption[];
  /** "per-kg" | "per-piece" | "fixed" - controls the selector shown on the product page */
  priceType?: "per-kg" | "per-piece" | "fixed";
  /** Seasons/events this product is featured for, e.g. ["christmas"] - editorial promotion
   * (which items appear in the homepage's "Christmas Pre-Orders" teaser), separate from whether
   * the product can actually be pre-ordered for Christmas at all (see excludedFromChristmas). */
  featuredFor?: string[];
  /** Almost every product can be pre-ordered for Christmas by default - this opts a specific
   * product OUT (e.g. something that can't be held that long, or won't be in stock). */
  excludedFromChristmas?: boolean;
  /** Manual per-product Christmas price override, set via the Products sheet's `christmas_price`
   * column - same units as pricePerKg/price (a £/kg rate if priced by weight, a flat price
   * otherwise). Undefined means no Christmas-specific price is set for this product. Never shown
   * anywhere in the catalogue (see computeUnitPriceForOrder) - only used to compute an accurate
   * checkout-time estimate for a Christmas order, the real price is always recomputed server-side. */
  christmasPrice?: number;
  /** Per-product deposit required for a Christmas pre-order, set via the Products sheet's
   * "Christmas deposit" column (£ per unit). Blank means no per-product deposit - the blanket
   * default applies instead (see repriceCheckoutRequest). */
  christmasDeposit?: number;
  /** Optional date string for when pre-orders will be fulfilled/delivered */
  preOrderDelivery?: string;
  /** WooCommerce product id, needed to reference this product at checkout. */
  wooId: number;
};

/** All products, fetched server-side from WooCommerce (ISR-cached - see src/lib/woocommerce/products.ts). */
export async function getAllProducts(): Promise<Product[]> {
  return wooGetAllProducts();
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return wooGetProductBySlug(slug);
}

/** Get products featured for a specific season/event */
export async function getFeaturedProducts(feature: string): Promise<Product[]> {
  return wooGetFeaturedProducts(feature);
}
