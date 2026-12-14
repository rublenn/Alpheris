import Link from "next/link";
import type { ShopProduct } from "@/lib/shop-types";
import { ProductCard } from "./ProductCard";
import { EmptyState } from "./bits";

export function ProductGrid({ products, emptyText }: { products: ShopProduct[]; emptyText?: string }) {
  if (products.length === 0) {
    return (
      <EmptyState title="Nothing here yet.">
        {emptyText ?? "No products match these filters. Try clearing the search or choosing another category."}
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-16">
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  );
}

export function GridSkeleton() {
  return (
    <ul aria-hidden="true" className="grid animate-pulse grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i}>
          <div className="aspect-[4/5] bg-beige" />
          <div className="mt-4 h-3 w-1/2 bg-beige" />
          <div className="mt-3 h-6 w-3/4 bg-beige" />
        </li>
      ))}
    </ul>
  );
}

export const PER_PAGE = 24;

/**
 * One page of results (24 products) with page links underneath, so a category
 * with hundreds of products still loads quickly. `href(n)` builds the link to page n.
 */
export function PagedGrid({
  products,
  page,
  href,
  emptyText,
}: {
  products: ShopProduct[];
  page: number;
  href: (page: number) => string;
  emptyText?: string;
}) {
  const pages = Math.max(1, Math.ceil(products.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = products.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - current) <= 1);
  const chip = "flex h-11 min-w-11 items-center justify-center border px-3 text-[13px] transition-colors";
  return (
    <>
      <ProductGrid products={shown} emptyText={emptyText} />
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-16 flex flex-wrap items-center justify-center gap-2">
          {current > 1 && (
            <Link href={href(current - 1)} rel="prev" className={`${chip} border-line text-ink hover:border-ink/40`}>
              ← Previous
            </Link>
          )}
          {nums.map((n, i) => (
            <span key={n} className="flex items-center gap-2">
              {i > 0 && n - nums[i - 1] > 1 && <span className="text-muted">…</span>}
              <Link
                href={href(n)}
                aria-current={n === current ? "page" : undefined}
                className={`${chip} ${n === current ? "border-accent bg-accent text-ivory" : "border-line text-ink hover:border-ink/40"}`}
              >
                {n}
              </Link>
            </span>
          ))}
          {current < pages && (
            <Link href={href(current + 1)} rel="next" className={`${chip} border-line text-ink hover:border-ink/40`}>
              Next →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

/** URL for a results page with these filters (defaults left out). */
export function filtersHref(base: string, f: Record<string, string | number | boolean | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === false || v === "" || (k === "sort" && v === "newest") || (k === "page" && v === 1)) continue;
    u.set(k === "inStock" ? "stock" : k, v === true ? "1" : String(v));
  }
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}
