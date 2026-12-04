import type { Product, SizeOption } from "@/lib/products";
import { removeLongDashes } from "@/lib/text";
import type { WooProduct, WooProductVariation } from "./types";

/**
 * Steve Hatt's product data model needs several fields WooCommerce core has no concept of
 * (per-kg pricing, prep options, sustainability copy, Christmas featuring). Until the fresh
 * WordPress instance's product data model is finalised (see migration plan), these are read
 * from WooCommerce custom meta fields with the key names below. Missing meta defaults safely
 * rather than throwing, since the exact WP-side field names may still change.
 */
const META_KEYS = {
  pricePerKg: "_steve_hatt_price_per_kg",
  priceType: "_steve_hatt_price_type", // "per-kg" | "per-piece" | "fixed"
  tag: "_steve_hatt_tag",
  preparation: "_steve_hatt_preparation", // JSON string array
  origin: "_steve_hatt_origin",
  sustainability: "_steve_hatt_sustainability",
  storage: "_steve_hatt_storage",
  featuredFor: "_steve_hatt_featured_for", // JSON string array
  excludedFromChristmas: "_steve_hatt_excluded_from_christmas", // "true" | "false"
  christmasPrice: "_steve_hatt_christmas_price", // manual Christmas price override, same units as price/pricePerKg
  christmasDeposit: "_steve_hatt_christmas_deposit", // per-product Christmas deposit (£ per unit)
  preOrderDelivery: "_steve_hatt_pre_order_delivery",
  weight: "_steve_hatt_weight", // pack size label shown beside the price, e.g. "Approx. 250g"
  preparationNotes: "_steve_hatt_preparation_notes",
  outOfSeason: "_steve_hatt_out_of_season", // "yes" when marked Out of season (distinct from plain out of stock) // one "Option: what it means" line per preparation option
} as const;

/** Turns the "Option: what it means" lines into a lookup, ignoring any line without a description. */
function parsePreparationNotes(raw: string): Record<string, string> {
  const notes: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const at = line.indexOf(":");
    if (at <= 0) continue;
    const text = line.slice(at + 1).trim();
    if (text) notes[line.slice(0, at).trim()] = text;
  }
  return notes;
}

/**
 * The WooCommerce REST API runs `description` through `wpautop` on output, wrapping plain text
 * in `<p>` tags (and turning blank lines into separate paragraphs) - regardless of whether the
 * content was written as HTML or plain text. This app always treats description as plain text
 * (rendered directly in JSX, and reused verbatim as the page's meta description), so strip that
 * formatting back out rather than rendering literal "<p>" characters or shipping HTML in a meta tag.
 */
function stripHtml(html: string): string {
  return removeLongDashes(html
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8216;|&lsquo;/g, "‘")
    .replace(/&#8220;|&ldquo;/g, "“")
    .replace(/&#8221;|&rdquo;/g, "”")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .trim());
}

function readMeta(metaData: WooProduct["meta_data"], key: string): string {
  const entry = metaData.find((m) => m.key === key);
  return typeof entry?.value === "string" ? removeLongDashes(entry.value) : "";
}

function readMetaJsonArray(metaData: WooProduct["meta_data"], key: string): string[] {
  const raw = readMeta(metaData, key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** The size's manual Christmas price, if one is set (blank or 0 means none). */
function readChristmasPrice(meta: { key: string; value: unknown }[] | undefined): number | undefined {
  const value = meta?.find((m) => m.key === META_KEYS.christmasPrice)?.value;
  return typeof value === "string" ? Number.parseFloat(value) || undefined : undefined;
}

export function mapWooVariationToSizeOption(variation: WooProductVariation): SizeOption {
  const label = variation.attributes.map((a) => a.option).join(" ") || `Variation ${variation.id}`;
  return {
    label,
    price: Number.parseFloat(variation.price) || 0,
    wooVariationId: variation.id,
    christmasPrice: readChristmasPrice(variation.meta_data),
  };
}

function formatPriceLabel(product: Product): string {
  if (product.priceType === "per-kg") return `£${product.pricePerKg.toFixed(2)}/kg`;
  if (product.priceType === "per-piece") return `£${product.price.toFixed(2)} each`;
  if (product.sizeOptions && product.sizeOptions.length > 0) return `From £${product.price.toFixed(2)}`;
  return `£${product.price.toFixed(2)}`;
}

export function mapWooProductToProduct(wooProduct: WooProduct, variations: WooProductVariation[] = []): Product {
  const priceTypeRaw = readMeta(wooProduct.meta_data, META_KEYS.priceType);
  const priceType: Product["priceType"] =
    priceTypeRaw === "per-kg" || priceTypeRaw === "per-piece" || priceTypeRaw === "fixed" ? priceTypeRaw : "fixed";

  const sizeOptions = variations.length > 0 ? variations.map(mapWooVariationToSizeOption) : undefined;

  const base: Product = {
    wooId: wooProduct.id,
    slug: wooProduct.slug,
    name: removeLongDashes(wooProduct.name),
    // WooCommerce's built-in fallback category is spelt the American way.
    category: (wooProduct.categories[0]?.name ?? "").replace(/^Uncategorized$/, "Uncategorised"),
    price: Number.parseFloat(wooProduct.price || wooProduct.regular_price) || 0,
    priceLabel: "",
    pricePerKg: Number.parseFloat(readMeta(wooProduct.meta_data, META_KEYS.pricePerKg)) || 0,
    weight: readMeta(wooProduct.meta_data, META_KEYS.weight),
    preparationNotes: parsePreparationNotes(readMeta(wooProduct.meta_data, META_KEYS.preparationNotes)),
    image: wooProduct.images[0]?.src ?? "",
    tag: readMeta(wooProduct.meta_data, META_KEYS.tag),
    description: stripHtml(wooProduct.description),
    preparation: readMetaJsonArray(wooProduct.meta_data, META_KEYS.preparation),
    origin: readMeta(wooProduct.meta_data, META_KEYS.origin),
    sustainability: readMeta(wooProduct.meta_data, META_KEYS.sustainability),
    storage: readMeta(wooProduct.meta_data, META_KEYS.storage),
    stockStatus:
      wooProduct.stock_status === "outofstock" || wooProduct.stock_status === "onbackorder" ? wooProduct.stock_status : "instock",
    outOfSeason: readMeta(wooProduct.meta_data, META_KEYS.outOfSeason) === "yes",
    sizeOptions,
    priceType,
    featuredFor: readMetaJsonArray(wooProduct.meta_data, META_KEYS.featuredFor),
    excludedFromChristmas: readMeta(wooProduct.meta_data, META_KEYS.excludedFromChristmas) === "true",
    christmasPrice: Number.parseFloat(readMeta(wooProduct.meta_data, META_KEYS.christmasPrice)) || undefined,
    christmasDeposit: Number.parseFloat(readMeta(wooProduct.meta_data, META_KEYS.christmasDeposit)) || undefined,
    preOrderDelivery: readMeta(wooProduct.meta_data, META_KEYS.preOrderDelivery) || undefined,
  };

  return { ...base, priceLabel: formatPriceLabel(base) };
}
