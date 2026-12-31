import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { adminDb, isDbConfigured, publicDb } from "./supabase";
import {
  fromPrice,
  productAvailability,
  type ShopBrand,
  type ShopCategory,
  type ShopProduct,
} from "./shop-types";

/**
 * Reads the whole public catalogue in one go and keeps it in Next.js's cache.
 * The admin panel clears the "catalog" tag after every change, so edits show
 * up straight away. A shop of this size (hundreds of products) is small
 * enough that filtering in memory is fast and simple.
 */
export type Catalog = {
  categories: ShopCategory[];
  brands: ShopBrand[];
  products: ShopProduct[];
};

export const CATALOG_TAG = "catalog";

const empty: Catalog = { categories: [], brands: [], products: [] };

export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return empty;
  // Preview builds (Netlify branch deploys) also show products that are hidden on the
  // live site, so new uploads can be checked before they go live. Live builds never do.
  const showHidden = process.env.SHOW_HIDDEN_PRODUCTS === "1";
  const db = showHidden ? adminDb() : publicDb();

  // Supabase sends at most 1000 rows per request, so products are read in pages.
  const PAGE = 1000;
  const productPage = (from: number) =>
    db
      .from("products")
      .select(
        `id, slug, name, description, material, specifications, swatch, is_featured, star_order, is_sample, created_at, price_unit,
         category:categories!inner(slug, name, swatch, is_active),
         subcategory:subcategories(slug, name),
         brand:brands(slug, name, is_active),
         images:product_images(url, alt, sort_order),
         variants(id, sku, label, colour, finish, dimensions, thickness, price_paise, sale_price_paise, stock, sort_order, image_url, thumb_url, is_active)`,
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);

  const [cats, brands, first] = await Promise.all([
    db.from("categories").select("id, slug, name, blurb, image_url, swatch, subcategories(slug, name, sort_order)").eq("is_active", true).order("sort_order").order("name"),
    db.from("brands").select("id, slug, name, description, logo_url, is_sample").eq("is_active", true).order("sort_order").order("name"),
    productPage(0),
  ]);
  const products = { error: first.error, data: [...(first.data ?? [])] };
  for (let from = PAGE; !products.error && products.data.length === from; from += PAGE) {
    const next = await productPage(from);
    products.error = next.error;
    products.data.push(...(next.data ?? []));
  }

  const error = cats.error ?? brands.error ?? products.error;
  if (error) throw new Error(`Could not load the catalogue: ${error.message}`);

  return {
    categories: (cats.data ?? []).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      blurb: c.blurb,
      imageUrl: c.image_url,
      swatch: c.swatch,
      subcategories: [...((c.subcategories ?? []) as { slug: string; name: string; sort_order: number }[])]
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map(({ slug, name }) => ({ slug, name })),
    })),
    brands: (brands.data ?? []).map((b) => ({
      id: b.id,
      slug: b.slug,
      name: b.name,
      description: b.description,
      logoUrl: b.logo_url,
      isSample: b.is_sample,
    })),
    products: (products.data ?? [])
      .filter((p) => (p.category as unknown as { is_active: boolean } | null)?.is_active !== false)
      // Supabase returns joined rows as objects; RLS already hides inactive ones.
      .map((p) => {
        const category = p.category as unknown as { slug: string; name: string; swatch: ShopCategory["swatch"] };
        const rawBrand = p.brand as unknown as { slug: string; name: string; is_active: boolean } | null;
        const brand = rawBrand?.is_active === false ? null : rawBrand;
        const subcategory = p.subcategory as unknown as { slug: string; name: string } | null;
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          material: p.material,
          specifications: (p.specifications ?? {}) as Record<string, string>,
          swatch: p.swatch,
          isFeatured: p.is_featured,
          starOrder: p.star_order,
          isSample: p.is_sample,
          createdAt: p.created_at,
          priceUnit: p.price_unit,
          category: { slug: category.slug, name: category.name, swatch: category.swatch },
          subcategory: subcategory ? { slug: subcategory.slug, name: subcategory.name } : null,
          brand: brand ? { slug: brand.slug, name: brand.name } : null,
          images: [...(p.images ?? [])]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((i) => ({ url: i.url, alt: i.alt })),
          variants: [...(p.variants ?? [])]
            .filter((v) => v.is_active !== false)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((v) => ({
              id: v.id,
              sku: v.sku,
              label: v.label,
              colour: v.colour,
              finish: v.finish,
              dimensions: v.dimensions,
              thickness: v.thickness,
              pricePaise: v.price_paise,
              salePricePaise: v.sale_price_paise,
              stock: v.stock,
              imageUrl: v.image_url,
              thumbUrl: v.thumb_url ?? v.image_url,
            })),
        } satisfies ShopProduct;
      })
      .filter((p) => p.variants.length > 0),
  };
}

export async function getProduct(slug: string) {
  const { products } = await getCatalog();
  return products.find((p) => p.slug === slug) ?? null;
}

export async function getFeaturedProducts(limit = 8) {
  const { products } = await getCatalog();
  // Only products marked as star products, in the order set in admin (no fallback).
  return products
    .filter((p) => p.isFeatured)
    .sort((a, b) => a.starOrder - b.starOrder)
    .slice(0, limit);
}

// ───────────── search & filters ─────────────

export type SortKey = "newest" | "price-asc" | "price-desc" | "name";

export type ProductFilters = {
  q?: string;
  category?: string;
  brand?: string;
  /** Subcategory slug (only inside a category page). */
  sub?: string;
  /** 1-based page of results. */
  page?: number;
  /** Only show products that can be bought online right now. */
  inStock?: boolean;
  sort?: SortKey;
};

export function readFilters(params: Record<string, string | string[] | undefined>): ProductFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const sort = one("sort");
  return {
    q: one("q")?.slice(0, 80),
    category: one("category"),
    brand: one("brand"),
    sub: one("sub"),
    page: Math.max(1, parseInt(one("page") ?? "1", 10) || 1),
    inStock: one("stock") === "1",
    sort: (["newest", "price-asc", "price-desc", "name"] as const).find((s) => s === sort) ?? "newest",
  };
}

export function filterProducts(products: ShopProduct[], f: ProductFilters) {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const list = products.filter((p) => {
    if (f.category && p.category.slug !== f.category) return false;
    if (f.brand && p.brand?.slug !== f.brand) return false;
    if (f.sub && p.subcategory?.slug !== f.sub) return false;
    if (f.inStock) {
      const a = productAvailability(p);
      if (a !== "in-stock" && a !== "low-stock") return false;
    }
    if (words.length) {
      const haystack = [
        p.name,
        p.description,
        p.material,
        p.category.name,
        p.subcategory?.name,
        p.brand?.name,
        ...p.variants.flatMap((v) => [v.label, v.sku, v.colour, v.finish]),
      ]
        .join(" ")
        .toLowerCase();
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });

  const price = (p: ShopProduct, missing: number) => fromPrice(p) ?? missing;
  switch (f.sort) {
    case "price-asc":
      return list.sort((a, b) => price(a, Infinity) - price(b, Infinity));
    case "price-desc":
      return list.sort((a, b) => price(b, -1) - price(a, -1));
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name));
    default:
      return list; // already newest first
  }
}

/** A finished project shown under "Proof of work" on the homepage. */
export type ShopProject = { id: string; title: string; location: string; description: string; imageUrl: string };

/** Shown projects with a photo, in display order. Cleared with the catalogue after admin edits. */
export async function getProjects(): Promise<ShopProject[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return [];
  const { data, error } = await publicDb()
    .from("projects")
    .select("id, title, location, description, image_url")
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (error) {
    // Never take the homepage down over this section; it is simply hidden.
    console.error(`Could not load projects: ${error.message}`);
    return [];
  }
  return (data ?? [])
    .filter((p) => p.image_url)
    .map((p) => ({ id: p.id, title: p.title, location: p.location, description: p.description, imageUrl: p.image_url! }));
}

/** An interior service, edited in admin (Services). */
export type ShopService = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  includes: string[];
  imageUrl: string | null;
  swatch: ShopCategory["swatch"];
};

export async function getServices(): Promise<ShopService[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return [];
  const { data, error } = await publicDb()
    .from("services")
    .select("id, slug, name, summary, includes, image_url, swatch")
    .order("sort_order")
    .order("name");
  if (error) {
    console.error(`Could not load services: ${error.message}`);
    return [];
  }
  return (data ?? []).map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    summary: s.summary,
    includes: s.includes ?? [],
    imageUrl: s.image_url,
    swatch: s.swatch,
  }));
}

/** A downloadable catalogue (PDF), edited in admin (Catalogues). */
export type ShopCatalogue = { id: string; title: string; description: string; fileUrl: string; fileSize: number | null; coverUrl: string | null };

export async function getCatalogues(): Promise<ShopCatalogue[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return [];
  const { data, error } = await publicDb()
    .from("catalogues")
    .select("id, title, description, file_url, file_size, cover_url")
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (error) {
    console.error(`Could not load catalogues: ${error.message}`);
    return [];
  }
  return (data ?? [])
    .filter((c) => c.file_url)
    .map((c) => ({ id: c.id, title: c.title, description: c.description, fileUrl: c.file_url!, fileSize: c.file_size, coverUrl: c.cover_url }));
}

/** What the header dropdowns list. */
export type NavMenu = {
  categories: { slug: string; name: string }[];
  services: { slug: string; name: string }[];
  brands: { slug: string; name: string }[];
  catalogues: { id: string; title: string; fileUrl: string }[];
};

export async function getNavMenu(): Promise<NavMenu> {
  const [catalog, services, catalogues] = await Promise.all([getCatalog(), getServices(), getCatalogues()]);
  const withProducts = new Set(catalog.products.map((p) => p.brand?.slug).filter(Boolean));
  return {
    categories: catalog.categories.map((c) => ({ slug: c.slug, name: c.name })),
    services: services.map((s) => ({ slug: s.slug, name: s.name })),
    brands: catalog.brands.filter((b) => withProducts.has(b.slug)).map((b) => ({ slug: b.slug, name: b.name })),
    catalogues: catalogues.map((c) => ({ id: c.id, title: c.title, fileUrl: c.fileUrl })),
  };
}

/** Photos uploaded in admin for fixed spots on the site, by key (e.g. "why-1"). */
export async function getSiteImages(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return {};
  const { data, error } = await publicDb().from("site_images").select("key, image_url");
  if (error) {
    console.error(`Could not load site images: ${error.message}`);
    return {};
  }
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.image_url]));
}

export type SiteReview = { id: string; name: string; place: string; rating: number; body: string; source: string; date: string | null };
/** Every review shown on the site (not just the ones loaded as cards). */
/** `breakdown[0]` = number of 5-star reviews … `breakdown[4]` = 1-star. */
export type ReviewStats = { count: number; average: number; breakdown: number[] };

/** Homepage reviews (entered in admin or written by customers). Hidden ones are left out. */
export async function getReviews(): Promise<{ reviews: SiteReview[]; stats: ReviewStats }> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return { reviews: [], stats: { count: 0, average: 0, breakdown: [0, 0, 0, 0, 0] } };
  const db = publicDb();
  const [{ data: reviews, error }, { data: ratings }] = await Promise.all([
    db.from("site_reviews").select("id, name, place, rating, body, source, review_date").eq("is_active", true).order("sort_order").order("created_at", { ascending: false }).limit(30),
    db.from("site_reviews").select("rating").eq("is_active", true).limit(20000),
  ]);
  if (error) console.error(`Could not load reviews: ${error.message}`);
  const all = ratings ?? [];
  return {
    stats: {
      count: all.length,
      average: all.length ? all.reduce((n, r) => n + Number(r.rating), 0) / all.length : 0,
      breakdown: [5, 4, 3, 2, 1].map((star) => all.filter((r) => Math.round(Number(r.rating)) === star).length),
    },
    reviews: (reviews ?? []).map((r) => ({ id: r.id, name: r.name, place: r.place, rating: r.rating, body: r.body, source: r.source, date: r.review_date })),
  };
}

export const SOCIAL_KEYS = { facebook: "social-facebook", instagram: "social-instagram" } as const;
export type SocialLinks = { facebook: string | null; instagram: string | null };

/** The shop's Facebook and Instagram page links, set in admin → Homepage photos. Empty = button hidden. */
export async function getSocialLinks(): Promise<SocialLinks> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  if (!isDbConfigured()) return { facebook: null, instagram: null };
  const { data, error } = await adminDb().from("site_settings").select("key, value").in("key", Object.values(SOCIAL_KEYS));
  if (error) console.error(`Could not load social links: ${error.message}`);
  const get = (k: string) => (data ?? []).find((r) => r.key === k)?.value || null;
  return { facebook: get(SOCIAL_KEYS.facebook), instagram: get(SOCIAL_KEYS.instagram) };
}
