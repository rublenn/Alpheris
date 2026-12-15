import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { filterProducts, getCatalog, readFilters } from "@/lib/shop";
import { PageIntro } from "@/components/shop/bits";
import { FilterBar } from "@/components/shop/FilterBar";
import Link from "next/link";
import { GridSkeleton, PagedGrid, filtersHref } from "@/components/shop/ProductGrid";

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { categories } = await getCatalog();
  const category = categories.find((c) => c.slug === slug);
  return category ? { title: category.name, description: category.blurb } : { title: "Category not found" };
}

/** Prerender the pages that exist at build time; new ones are rendered on first visit. */
export async function generateStaticParams() {
  const { categories } = await getCatalog();
  return categories.length ? categories.map((c) => ({ slug: c.slug })) : [{ slug: "_" }];
}

export default function CategoryPage(props: PageProps<"/categories/[slug]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageIntro title="Loading…" />
          <section className="shell py-12"><GridSkeleton /></section>
        </>
      }
    >
      <CategoryPageContent {...props} />
    </Suspense>
  );
}

async function CategoryPageContent({ params, searchParams }: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  const { categories } = await getCatalog();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  return (
    <>
      <PageIntro
        crumbs={[{ label: "Categories", href: "/categories" }, { label: category.name }]}
        eyebrow="Category"
        title={category.name}
      >
        {category.blurb}
      </PageIntro>
      <section className="shell py-12 lg:py-16">
        <Suspense fallback={<GridSkeleton />}>
          <Results slug={slug} searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}

async function Results({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: PageProps<"/categories/[slug]">["searchParams"];
}) {
  const filters = readFilters(await searchParams);
  const { products, brands, categories } = await getCatalog();
  const inCategory = products.filter((p) => p.category.slug === slug);
  const brandOptions = brands.filter((b) => inCategory.some((p) => p.brand?.slug === b.slug));
  // Only groups that have products; "Other" collects products not in a group.
  const subs = (categories.find((c) => c.slug === slug)?.subcategories ?? [])
    .map((s) => ({ ...s, count: inCategory.filter((p) => p.subcategory?.slug === s.slug).length }))
    .filter((s) => s.count > 0);
  const results = filterProducts(inCategory, filters);
  const base = `/categories/${slug}`;
  const keepFilters = { q: filters.q, brand: filters.brand, sort: filters.sort, inStock: filters.inStock };
  const href = (page: number) => filtersHref(base, { ...keepFilters, sub: filters.sub, page });
  return (
    <>
      <FilterBar action={base} filters={filters} brands={brandOptions} resultCount={results.length} keep={{ sub: filters.sub }} />
      {subs.length > 0 && (
        <nav aria-label="Types" className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {[{ slug: "", name: "All", count: inCategory.length }, ...subs].map((s) => {
            const active = (filters.sub ?? "") === s.slug;
            return (
              <Link
                key={s.slug || "all"}
                href={filtersHref(base, { ...keepFilters, sub: s.slug })}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap border px-4 py-2.5 text-[13px] transition-colors ${active ? "border-accent bg-accent text-ivory" : "border-line text-ink hover:border-ink/40"}`}
              >
                {s.name} <span className={active ? "text-ivory/70" : "text-muted"}>({s.count})</span>
              </Link>
            );
          })}
        </nav>
      )}
      <div className="mt-12">
        <PagedGrid products={results} page={filters.page ?? 1} href={href} />
      </div>
    </>
  );
}
