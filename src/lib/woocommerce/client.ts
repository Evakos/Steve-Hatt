import "server-only";
import { getServerEnv } from "@/lib/env";

interface WooFetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  searchParams?: Record<string, string | number | undefined>;
  /** Passed straight through to Next's extended fetch() for ISR-style caching. Omit for always-fresh requests. */
  next?: NextFetchRequestConfig;
}

export interface WooPage<T> {
  data: T;
  /** Total number of pages for this query, from X-WP-TotalPages. 1 when no header is sent. */
  totalPages: number;
  /** Total number of items for this query, from X-WP-Total. */
  total: number;
}

/** Like wooFetch, but also exposes the X-WP-Total/X-WP-TotalPages headers so callers can page
 * deterministically instead of fetching speculative pages that 400. */
export async function wooFetchPage<T>(path: string, options: WooFetchOptions = {}): Promise<WooPage<T>> {
  const env = getServerEnv();
  const url = new URL(`/wp-json/wc/v3/${path.replace(/^\//, "")}`, env.WOOCOMMERCE_URL);
  for (const [key, value] of Object.entries(options.searchParams ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const auth = Buffer.from(`${env.WOOCOMMERCE_CONSUMER_KEY}:${env.WOOCOMMERCE_CONSUMER_SECRET}`).toString("base64");

  const request = () =>
    fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      next: options.next,
    });

  let res = await request();
  if ((options.method ?? "GET") === "GET") {
    for (const waitMs of [1500, 4000, 8000]) {
      if (![500, 502, 503, 504].includes(res.status)) break;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      res = await request();
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`WooCommerce API error ${res.status} for ${options.method ?? "GET"} ${path}: ${text}`);
  }

  const totalPages = Number.parseInt(res.headers.get("X-WP-TotalPages") ?? "1", 10);
  const total = Number.parseInt(res.headers.get("X-WP-Total") ?? "0", 10);
  return { data: (await res.json()) as T, totalPages: Number.isFinite(totalPages) && totalPages > 0 ? totalPages : 1, total: Number.isFinite(total) ? total : 0 };
}

export interface WooShopSettings {
  store_address: string;
  store_address_2: string;
  store_city: string;
  store_postcode: string;
  store_country: string;
  store_email: string;
  store_phone: string;
}

/** Fetch WooCommerce shop settings (address, phone, email) from the General settings page. */
export async function getWooShopSettings(): Promise<WooShopSettings | null> {
  try {
    return await wooFetch<WooShopSettings>("system_settings");
  } catch {
    return null;
  }
}

/** Thin server-only fetch wrapper over the WooCommerce REST API (wc/v3). Never import this from a "use client" file. */
export async function wooFetch<T>(path: string, options: WooFetchOptions = {}): Promise<T> {
  const env = getServerEnv();
  const url = new URL(`/wp-json/wc/v3/${path.replace(/^\//, "")}`, env.WOOCOMMERCE_URL);
  for (const [key, value] of Object.entries(options.searchParams ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const auth = Buffer.from(`${env.WOOCOMMERCE_CONSUMER_KEY}:${env.WOOCOMMERCE_CONSUMER_SECRET}`).toString("base64");

  const request = () =>
    fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      next: options.next,
    });

  let res = await request();
  // WordPress answers 500/502/503/504 for a few moments while it updates itself or its database is busy ("Briefly
  // unavailable for scheduled maintenance", "Error establishing a database connection"). Reads are safe to repeat, so wait and try again rather than failing a build or a page.
  // Writes are never repeated.
  if ((options.method ?? "GET") === "GET") {
    for (const waitMs of [1500, 4000, 8000]) {
      if (![500, 502, 503, 504].includes(res.status)) break;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      res = await request();
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`WooCommerce API error ${res.status} for ${options.method ?? "GET"} ${path}: ${text}`);
  }

  return res.json() as Promise<T>;
}
