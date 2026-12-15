import type { Swatch } from "./catalog";

/** Shapes used by the shop pages. Safe to import in browser components. */

export type CategorySwatch = Swatch & { looks?: Swatch[] };

export type ShopCategory = {
  id: string;
  slug: string;
  name: string;
  blurb: string;
  imageUrl: string | null;
  swatch: CategorySwatch | null;
  /** Groups inside this category (Locks, Handles…), in display order. */
  subcategories: { slug: string; name: string }[];
};

export type ShopBrand = {
  id: string;
  slug: string;
  name: string;
  description: string;
  logoUrl: string | null;
  isSample: boolean;
};

export type Availability = "in-stock" | "low-stock" | "out-of-stock" | "on-request";

export type ShopVariant = {
  id: string;
  sku: string;
  label: string;
  colour: string | null;
  finish: string | null;
  dimensions: string | null;
  thickness: string | null;
  /** Normal price in paise. null = price on request (not sold online). */
  pricePaise: number | null;
  salePricePaise: number | null;
  stock: number;
  /** Photo of this option (e.g. one design), if it has its own. */
  imageUrl: string | null;
  /** Small (400px) copy of the photo for grids and cards; falls back to the full photo. */
  thumbUrl: string | null;
};

export type ShopProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  material: string | null;
  specifications: Record<string, string>;
  swatch: Swatch | null;
  isFeatured: boolean;
  /** Position among the homepage star products. */
  starOrder: number;
  isSample: boolean;
  createdAt: string;
  /** What one price buys: "sheet", "roll", "piece", "set of 2"… */
  priceUnit: string | null;
  category: { slug: string; name: string; swatch: CategorySwatch | null };
  subcategory: { slug: string; name: string } | null;
  brand: { slug: string; name: string } | null;
  images: { url: string; alt: string }[];
  variants: ShopVariant[];
};

export const LOW_STOCK = 5;

/** The photo to show for a product in lists: its own first photo, else the first option photo. */
export function coverImage(p: Pick<ShopProduct, "images" | "variants" | "name">): { url: string; alt: string } | null {
  if (p.images[0]) return p.images[0];
  const v = p.variants.find((x) => x.thumbUrl ?? x.imageUrl);
  const url = v?.thumbUrl ?? v?.imageUrl;
  return v && url ? { url, alt: `${p.name}, ${v.label}` } : null;
}

/** What the customer actually pays for one unit. */
export function unitPrice(v: Pick<ShopVariant, "pricePaise" | "salePricePaise">) {
  return v.salePricePaise ?? v.pricePaise;
}

/** The shop does not track stock: anything with a price can be ordered. */
export function variantAvailability(v: ShopVariant): Availability {
  return unitPrice(v) == null ? "on-request" : "in-stock";
}

/** " / sheet", " / set of 2", shown after a price. */
export function perUnit(unit: string | null | undefined) {
  return unit ? ` / ${unit}` : "";
}

export function productAvailability(p: ShopProduct): Availability {
  const all = p.variants.map(variantAvailability);
  if (all.includes("in-stock")) return "in-stock";
  if (all.includes("low-stock")) return "low-stock";
  if (all.includes("out-of-stock")) return "out-of-stock";
  return "on-request";
}

/** Lowest price a customer can pay for this product, or null if none are priced. */
export function fromPrice(p: ShopProduct): number | null {
  const prices = p.variants.map(unitPrice).filter((n): n is number => n != null);
  return prices.length ? Math.min(...prices) : null;
}

export const availabilityLabel: Record<Availability, string> = {
  "in-stock": "In stock",
  "low-stock": "Only a few left",
  "out-of-stock": "Out of stock",
  "on-request": "Price on request",
};

/**
 * Product photos (handles, locks, doors) are shown whole on white, so nothing is cut off.
 * Material categories keep the edge-to-edge look, where the photo is the surface itself.
 */
const WHOLE_PHOTO_CATEGORIES = new Set(["hardware-accessories", "readymade-door", "furniture"]);
export function photoFit(categorySlug: string): "cover" | "contain" {
  return WHOLE_PHOTO_CATEGORIES.has(categorySlug) ? "contain" : "cover";
}
