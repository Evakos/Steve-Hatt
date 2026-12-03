"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { isOutOfSeason } from "@/lib/out-of-season";
import Link from "next/link";
import type { Product } from "@/lib/products";
import { christmasAmount } from "@/components/christmas-price-line";
import { useChristmasActive } from "@/lib/use-christmas-active";
import { Snowflake } from "lucide-react";
import type { SVGProps } from "react";
import {
  AllCategoryIcon,
  FreshCategoryIcon,
  CuredCategoryIcon,
  SmokedCategoryIcon,
  ShellfishCategoryIcon,
  OystersCategoryIcon,
  UncategorizedCategoryIcon,
} from "@/components/category-icons";

interface Props {
  products: Product[];
}

// Maps WooCommerce category names to an icon. Falls back to no icon for any category not in
// this set (e.g. a new one added in wp-admin) rather than guessing.
const categoryIcons: Record<string, (props: SVGProps<SVGSVGElement>) => React.ReactElement> = {
  Fresh: FreshCategoryIcon,
  Cured: CuredCategoryIcon,
  Smoked: SmokedCategoryIcon,
  Shellfish: ShellfishCategoryIcon,
  Oysters: OystersCategoryIcon,
  Uncategorised: UncategorizedCategoryIcon,
};

/** The "Christmas" chip: not a WooCommerce category, so it has its own key. */
const CHRISTMAS_FILTER = "__christmas";

export default function ShopGrid({ products }: Props) {
  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const [selected, setSelected] = useState<string | null>(null);
  const christmasActive = useChristmasActive();

  // Almost every product can be pre-ordered for Christmas: this lists those that can (not opted out, and in stock).
  const visible =
    selected === CHRISTMAS_FILTER
      ? products.filter((p) => !p.excludedFromChristmas && p.stockStatus !== "outofstock")
      : selected
        ? products.filter((p) => p.category === selected)
        : products;

  return (
    <>
      {categories.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className={
              selected === null
                ? "flex items-center gap-1.5 bg-navy px-3 py-1.5 text-xs font-medium text-white transition-colors"
                : "flex items-center gap-1.5 border border-border bg-white px-3 py-1.5 text-xs font-medium text-navy transition-colors hover:border-navy/40"
            }
            style={{ borderRadius: "999px" }}
          >
            <AllCategoryIcon className="h-[18px] w-[18px]" />
            All
          </button>
          {christmasActive && (
            <button
              type="button"
              onClick={() => setSelected(CHRISTMAS_FILTER)}
              className={
                selected === CHRISTMAS_FILTER
                  ? "flex items-center gap-1.5 bg-[#1a3a2a] px-3 py-1.5 text-xs font-medium text-white transition-colors"
                  : "flex items-center gap-1.5 border border-[#1a3a2a]/25 bg-[#e8f5ed]/60 px-3 py-1.5 text-xs font-medium text-[#1a3a2a] transition-colors hover:border-[#1a3a2a]/50"
              }
              style={{ borderRadius: "999px" }}
            >
              <Snowflake className="h-[18px] w-[18px]" />
              Christmas
            </button>
          )}
          {categories.map((cat) => {
            const Icon = categoryIcons[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelected(cat)}
                className={
                  selected === cat
                    ? "flex items-center gap-1.5 bg-navy px-3 py-1.5 text-xs font-medium text-white transition-colors"
                    : "flex items-center gap-1.5 border border-border bg-white px-3 py-1.5 text-xs font-medium text-navy transition-colors hover:border-navy/40"
                }
                style={{ borderRadius: "999px" }}
              >
                {Icon && <Icon className="h-[18px] w-[18px]" />}
                {cat}
              </button>
            );
          })}
          <span className="ml-auto self-center text-sm text-text-light">
            {visible.length} product{visible.length === 1 ? "" : "s"}
          </span>
        </div>
      )}

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((p) => (
          <Link
            key={p.slug}
            href={`/shop/${p.slug}`}
            className="group border border-border bg-card p-4 transition-all hover:border-navy/30 hover:shadow-md"
            style={{ borderRadius: "5px" }}
          >
            <div className="relative mb-3 h-40 overflow-hidden bg-sand" style={{ borderRadius: "3px" }}>
              <Image src={p.image} alt={p.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition-transform group-hover:scale-105" />
              <span
                className="absolute left-2 top-2 bg-lobster px-2 py-1 text-[10px] font-medium tracking-wide text-white uppercase"
                style={{ borderRadius: "2px" }}
              >
                {p.tag}
              </span>
              {p.stockStatus === "outofstock" && (
                <span
                  className="absolute right-2 top-2 bg-navy px-2 py-1 text-[10px] font-medium tracking-wide text-white uppercase"
                  style={{ borderRadius: "2px" }}
                >
                  Sold out
                </span>
              )}
              {isOutOfSeason(p.slug) && (
                <span
                  className="absolute right-2 top-2 bg-[#1f7a4d] px-2 py-1 text-[10px] font-medium tracking-wide text-white uppercase"
                  style={{ borderRadius: "2px" }}
                >
                  Out of Season
                </span>
              )}
            </div>
            <h3 className="font-serif text-lg font-semibold text-navy">{p.name}</h3>
            <p className="mt-1 min-h-10 line-clamp-2 text-sm text-text-light">{p.description}</p>
            <div className="mt-3 flex items-center justify-between">
              <div>
                <span className="block text-base font-semibold text-navy">{p.priceLabel}</span>
                {christmasActive && christmasAmount(p) && (
                  <span className="block text-xs text-text-light">Christmas {christmasAmount(p)}</span>
                )}
              </div>
              <span
                className="bg-navy px-3 py-1.5 text-xs font-medium text-white transition-colors group-hover:bg-navy/90"
                style={{ borderRadius: "3px" }}
              >
                View
              </span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
