import Link from "next/link";
import type { Category } from "@/lib/catalog";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { MaterialSwatch } from "@/components/ui/MaterialSwatch";
import { Arrow } from "@/components/ui/Button";

/** The material families, as a simple grid of cards (no scroll animation). */
export function Categories({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <section id="categories" className="py-20 lg:py-28">
      <div className="shell">
        <SectionHeader index="01" eyebrow="Featured categories" title="Every surface, *considered.*">
          Browse the material families we supply.
        </SectionHeader>

        <ul className="mt-12 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={`/categories/${category.slug}`}
                className="group flex h-full flex-col border border-line bg-white transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(31,35,40,0.45)]"
              >
                <div className="relative aspect-[4/3] overflow-hidden border-b border-line bg-beige">
                  {category.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={category.imageUrl}
                      alt={category.name}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-luxe group-hover:scale-[1.04]"
                    />
                  ) : (
                    <MaterialSwatch swatch={category.swatch} className="h-full w-full" />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <h3 className="display text-[1.35rem] leading-tight sm:text-[1.6rem]">{category.name}</h3>
                  <p className="mt-2 line-clamp-2 hidden text-[13px] leading-relaxed text-muted sm:block">{category.blurb}</p>
                  <span className="mt-auto inline-flex items-center gap-2 pt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink">
                    View <Arrow className="transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
