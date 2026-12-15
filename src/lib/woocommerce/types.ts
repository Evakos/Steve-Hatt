/** Narrow types covering only the WooCommerce REST API (wc/v3) fields this app actually reads/writes. */

export interface WooImage {
  src: string;
}

export interface WooCategory {
  id: number;
  name: string;
  slug: string;
}

export interface WooAttribute {
  id: number;
  name: string;
  slug?: string;
  position?: number;
  visible?: boolean;
  variation: boolean;
  options: string[];
}

export interface WooProductInput {
  /** Only sent to turn a product into one with sizes. */
  type?: "simple" | "variable";
  name?: string;
  /** The page address (the last part of the product's URL). */
  slug?: string;
  /** Replaces the product's categories. Only ids are accepted by WooCommerce. */
  categories?: { id: number }[];
  /** Replaces the product's photos. WooCommerce downloads each `src` and adds it to its media library. */
  images?: { src: string; alt?: string }[];
  /** Sent back whole when only a size's name changes, so the product's list of sizes stays in step. */
  attributes?: WooAttribute[];
  regular_price?: string;
  /** WooCommerce's publish state (draft/pending/private/publish) - distinct from stock_status,
   * which lives on its own field below. */
  status?: "draft" | "pending" | "private" | "publish";
  /** Manual in/out/backorder availability, synced from the sheet's "Stock" column. */
  stock_status?: "instock" | "outofstock" | "onbackorder";
  /** Turn off quantity tracking so a manual stock_status (Out of stock) is honoured even when the
   * product has managed stock. */
  manage_stock?: boolean;
  /** Numeric stock level, synced from Airtable "Stock quantity". */
  stock_quantity?: number;
  description?: string;
  meta_data?: { key: string; value: string }[];
}

export interface WooProduct {
  id: number;
  name: string;
  slug: string;
  type: "simple" | "variable" | string;
  description: string;
  short_description: string;
  sku: string;
  price: string;
  regular_price: string;
  images: WooImage[];
  categories: WooCategory[];
  attributes: WooAttribute[];
  meta_data: { key: string; value: unknown }[];
  stock_status: "instock" | "outofstock" | "onbackorder" | string;
}

export interface WooProductVariation {
  id: number;
  status?: string;
  price: string;
  regular_price: string;
  attributes: { name: string; option: string }[];
  meta_data: { key: string; value: unknown }[];
}

export interface WooProductVariationInput {
  regular_price?: string;
  /** "private" hides the size from the shop without deleting it. */
  status?: "publish" | "private";
  /** Per-size extras such as the Christmas price ("" clears one). */
  meta_data?: { key: string; value: string }[];
  /** Renames the size: the attribute's name stays, only its option (the label customers see) changes. */
  attributes?: { name: string; option: string }[];
}

export interface WooOrderLineItemInput {
  /** Include when updating an existing line item (e.g. setting the final weighed price on
   * capture) - omit when adding a new line item to an order. */
  id?: number;
  product_id: number;
  variation_id?: number;
  quantity: number;
  /** Unit price for the line. Without this WooCommerce falls back to the product's base price
   * (the per-kg price), which is wrong for per-kg items - it ignores the chosen/estimated weight. */
  price?: string;
  /** Line totals (unit price x quantity). Setting these (with price) keeps the order total right. */
  subtotal?: string;
  total?: string;
  meta_data?: { key: string; value: string }[];
}

export interface WooOrderBilling {
  first_name: string;
  last_name: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  postcode?: string;
  country?: string;
  email: string;
  phone?: string;
}

export interface WooOrderInput {
  status?: string;
  set_paid?: boolean;
  transaction_id?: string;
  payment_method?: string;
  payment_method_title?: string;
  /** Free-text note on the order (WooCommerce's "customer provided note"); "" clears it. */
  customer_note?: string;
  /** Links the order to a WooCommerce customer account (see woocommerce/customers.ts) so it
   * shows up in that customer's /account order history. Omitted entirely for guest checkout. */
  customer_id?: number;
  /** Required when creating a new order; omit on partial updates (e.g. capture only needs to
   * touch status/line_items, resending billing risks clobbering anything staff edited in wp-admin). */
  billing?: WooOrderBilling;
  shipping?: WooOrderBilling;
  line_items?: WooOrderLineItemInput[];
  shipping_lines?: {
    method_id: string;
    method_title: string;
    total: string;
  }[];
  meta_data?: { key: string; value: string }[];
}

export interface WooOrderLineItem {
  id: number;
  product_id: number;
  name: string;
  quantity: number;
  total: string;
  meta_data: { key: string; display_key?: string; value: unknown; display_value?: unknown }[];
}

export interface WooOrder {
  id: number;
  number: string;
  status: string;
  total: string;
  date_completed?: string | null;
  date_paid?: string | null;
  transaction_id?: string;
  payment_method_title?: string;
  /** Shipping total for the order (delivery fee), as WooCommerce returns it. */
  shipping_total?: string;
  date_created: string;
  billing: WooOrderBilling;
  /** Delivery address - for delivery orders this mirrors billing (see create-order-from-payment.ts). */
  shipping?: WooOrderBilling;
  line_items: WooOrderLineItem[];
  /** Free-text note on the order (e.g. "TEST ORDER...", or anything staff add in WP admin). */
  customer_note?: string;
  meta_data: { key: string; value: unknown }[];
}

export interface WooCustomerAddress {
  first_name?: string;
  last_name?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  postcode?: string;
  country?: string;
  phone?: string;
}

export interface WooCustomerInput {
  email: string;
  first_name?: string;
  last_name?: string;
  billing?: WooCustomerAddress;
  shipping?: WooCustomerAddress;
  /** WooCommerce requires *some* password on create even though this app never uses it for
   * login (see src/lib/customer-auth.ts - auth is a passwordless magic link, not a WP password).
   * Set once to a random value and never surfaced or checked again. */
  password?: string;
}

export interface WooCustomer {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  billing: WooCustomerAddress;
  shipping: WooCustomerAddress;
}
