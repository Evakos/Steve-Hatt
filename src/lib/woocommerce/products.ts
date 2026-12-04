import "server-only";
import { wooFetch } from "./client";
import { mapWooProductToProduct } from "./map-product";
import type { WooCategory, WooProduct, WooProductInput, WooProductVariation, WooProductVariationInput } from "./types";
import type { Product } from "@/lib/products";
import type { PricingInput } from "@/lib/pricing";

export const PRODUCTS_TAG = "woo-products";

async function fetchVariationsIfVariable(wooProduct: WooProduct): Promise<WooProductVariation[]> {
  if (wooProduct.type !== "variable") return [];
  const variations = await wooFetch<WooProductVariation[]>(`products/${wooProduct.id}/variations`, {
    searchParams: { per_page: 100 },
    next: { revalidate: 120, tags: [PRODUCTS_TAG] },
  });
  // A size set to hidden in Airtable stays on the shop's books but isn't offered to customers.
  return variations.filter((v) => v.status !== "private");
}

export async function getAllProducts(): Promise<Product[]> {
  const wooProducts = await wooFetch<WooProduct[]>("products", {
    searchParams: { per_page: 100, status: "publish" },
    // Always fresh so stock/stickers (e.g. "Out of Season") reflect changes immediately; product
    // stock toggles are infrequent, and a small catalogue makes this cheap.
    next: { revalidate: 0 },
  });

  return Promise.all(
    wooProducts.map(async (wp) => mapWooProductToProduct(wp, await fetchVariationsIfVariable(wp)))
  );
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const matches = await wooFetch<WooProduct[]>("products", {
    searchParams: { slug },
    next: { revalidate: 0 },
  });
  const wooProduct = matches[0];
  if (!wooProduct) return undefined;
  return mapWooProductToProduct(wooProduct, await fetchVariationsIfVariable(wooProduct));
}

export async function getFeaturedProducts(feature: string): Promise<Product[]> {
  const all = await getAllProducts();
  return all.filter((p) => p.featuredFor?.includes(feature));
}

/** Used by the /admin/products sheet sync to write back name/price/status/description/meta. */
export async function updateWooProduct(id: number, input: WooProductInput): Promise<WooProduct> {
  return wooFetch<WooProduct>(`products/${id}`, { method: "PUT", body: input });
}

/** Adds a new simple product to the shop. WooCommerce makes it a simple product unless told otherwise. */
export async function createWooProduct(input: WooProductInput): Promise<WooProduct> {
  return wooFetch<WooProduct>("products", { method: "POST", body: input });
}

// Always-fresh reads for the Airtable sync, which needs to know what the shop holds right now
// (current photos and sizes) so it only changes what was actually edited.
export async function listAllWooProducts(): Promise<WooProduct[]> {
  return wooFetch<WooProduct[]>("products", { searchParams: { per_page: 100, status: "any" } });
}

export async function listWooCategories(): Promise<WooCategory[]> {
  return wooFetch<WooCategory[]>("products/categories", { searchParams: { per_page: 100 } });
}

export async function listWooVariations(parentProductId: number): Promise<WooProductVariation[]> {
  return wooFetch<WooProductVariation[]>(`products/${parentProductId}/variations`, { searchParams: { per_page: 100 } });
}

/** Adds a new size to a product that already has sizes. */
export async function createWooVariation(
  parentProductId: number,
  input: WooProductVariationInput & { attributes: { name: string; option: string }[] }
): Promise<WooProductVariation> {
  return wooFetch<WooProductVariation>(`products/${parentProductId}/variations`, { method: "POST", body: input });
}

export async function getWooProduct(id: number): Promise<WooProduct> {
  return wooFetch<WooProduct>(`products/${id}`);
}

/** Same sheet sync, for the weight/size-tiered products (variable products) where price lives on
 * each variation rather than the parent - see the "Variations" sheet tab. */
export async function updateWooProductVariation(
  parentProductId: number,
  variationId: number,
  input: WooProductVariationInput
): Promise<WooProductVariation> {
  return wooFetch<WooProductVariation>(`products/${parentProductId}/variations/${variationId}`, {
    method: "PUT",
    body: input,
  });
}

/**
 * Always-fresh (never cached) lookup used only for server-side repricing at checkout.
 * Deliberately bypasses the ISR-cached browsing path above - payment math must never trust a stale cache.
 * Returns raw pricing inputs (not a collapsed total) so the caller applies the same
 * `computeUnitPrice` priority logic used client-side, keeping pricing rules in one place.
 */
export async function getProductForPricing(
  wooProductId: number,
  wooVariationId?: number
): Promise<PricingInput | undefined> {
  const wooProduct = await wooFetch<WooProduct>(`products/${wooProductId}`, { next: { revalidate: 0 } });
  const pricePerKgMeta = wooProduct.meta_data.find((m) => m.key === "_steve_hatt_price_per_kg");
  const pricePerKg = typeof pricePerKgMeta?.value === "string" ? Number.parseFloat(pricePerKgMeta.value) || 0 : 0;
  const christmasPriceMeta = wooProduct.meta_data.find((m) => m.key === "_steve_hatt_christmas_price");
  const christmasPrice =
    typeof christmasPriceMeta?.value === "string" ? Number.parseFloat(christmasPriceMeta.value) || undefined : undefined;
  const christmasDepositMeta = wooProduct.meta_data.find((m) => m.key === "_steve_hatt_christmas_deposit");
  const christmasDeposit =
    typeof christmasDepositMeta?.value === "string" ? Number.parseFloat(christmasDepositMeta.value) || undefined : undefined;
  const excludedMeta = wooProduct.meta_data.find((m) => m.key === "_steve_hatt_excluded_from_christmas");
  const excludedFromChristmas = String(excludedMeta?.value ?? "").toLowerCase() === "true";

  if (wooVariationId) {
    const variation = await wooFetch<WooProductVariation>(`products/${wooProductId}/variations/${wooVariationId}`, {
      next: { revalidate: 0 },
    });
    // A sized product is priced by its size. On a Christmas order the size's own Christmas price
    // replaces it (computeUnitPriceForOrder); the product-level christmasPrice is not used.
    const sizeChristmasMeta = variation.meta_data?.find((m) => m.key === "_steve_hatt_christmas_price");
    const sizeOptionChristmasPrice =
      typeof sizeChristmasMeta?.value === "string" ? Number.parseFloat(sizeChristmasMeta.value) || undefined : undefined;
    const sizeDepositMeta = variation.meta_data?.find((m) => m.key === "_steve_hatt_christmas_deposit");
    const sizeChristmasDeposit =
      typeof sizeDepositMeta?.value === "string" ? Number.parseFloat(sizeDepositMeta.value) || undefined : undefined;
    return {
      pricePerKg,
      price: Number.parseFloat(wooProduct.price || wooProduct.regular_price) || 0,
      sizeOptionPrice: Number.parseFloat(variation.price) || 0,
      sizeOptionChristmasPrice,
      christmasPrice,
      // A size's own deposit, else the product's.
      christmasDeposit: sizeChristmasDeposit ?? christmasDeposit,
      excludedFromChristmas,
    };
  }

  return {
    pricePerKg,
    price: Number.parseFloat(wooProduct.price || wooProduct.regular_price) || 0,
    christmasPrice,
    christmasDeposit,
    excludedFromChristmas,
  };
}
