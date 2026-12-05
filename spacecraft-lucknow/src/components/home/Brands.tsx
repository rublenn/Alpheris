import Link from "next/link";
import type { Swatch } from "@/lib/catalog";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { MaterialSwatch } from "@/components/ui/MaterialSwatch";
import { Arrow } from "@/components/ui/Button";

/** What the homepage needs to know about each brand (built on the server from the database). */
export type BrandTeaser = {
  slug: string;
  name: string;
  logoUrl: string | null;
  isSample: boolean;
  categoryNames: string[];
  productCount: number;
  /** Up to four design photos from this brand's products. */
  photos: { url: string; alt: string; href: string }[];
  swatch: Swatch | null;
};

/** Featured brands: one card per brand with large photos of its designs. */
export function Brands({ brands }: { brands: BrandTeaser[] }) {
  const shown = brands.slice(0, 8);
  if (!shown.length) return null;

  return (
    <section id="brands" className="border-y border-line bg-white py-20 lg:py-28">
      <div className="shell">
        <SectionHeader index="02" eyebrow="Featured brands" title="Trusted names, *one roof.*">
          The brands we stock, with a few of their designs.
        </SectionHeader>

        <ul className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {shown.map((brand) => (
            <li key={brand.slug}>
              <Link href={`/brands/${brand.slug}`} className="panel group flex h-full flex-col overflow-hidden">
                <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-[2px] overflow-hidden bg-line">
                  {brand.photos.length ? (
                    [0, 1, 2, 3].map((n) => {
                      const photo = brand.photos[n % brand.photos.length];
                      return (
                        <div key={n} className="relative overflow-hidden bg-beige">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.url}
                            alt={n < brand.photos.length ? photo.alt : ""}
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-luxe group-hover:scale-[1.04]"
                          />
                        </div>
                      );
                    })
                  ) : brand.swatch ? (
                    <MaterialSwatch swatch={brand.swatch} className="col-span-2 row-span-2 h-full w-full" />
                  ) : (
                    <div className="col-span-2 row-span-2 bg-beige" />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-3">
                    <BrandMark name={brand.name} logoUrl={brand.logoUrl} />
                    <h3 className="display min-w-0 text-[1.7rem] leading-tight">{brand.name}</h3>
                  </div>
                  <p className="mt-1.5 text-[11px] uppercase tracking-[0.16em] text-muted">
                    {brand.categoryNames.join(" · ")}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-2 pt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink">
                    View {brand.productCount > 1 ? `${brand.productCount} products` : "products"}
                    <Arrow className="transition-transform group-hover:translate-x-1" />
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

/** The brand's logo in a small white tile; its initials until a logo is uploaded in admin. */
function BrandMark({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const initials = name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span className="flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-white shadow-[0_1px_2px_rgba(7,7,8,0.06)]">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={`${name} logo`} loading="lazy" className="h-full w-full object-contain p-1.5" />
      ) : (
        <span aria-hidden="true" className="metal-text font-display text-[1.05rem] italic">{initials}</span>
      )}
    </span>
  );
}
