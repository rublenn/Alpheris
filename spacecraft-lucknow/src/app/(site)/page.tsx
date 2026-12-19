import { Hero } from "@/components/home/Hero";
import { Categories } from "@/components/home/Categories";
import { Brands } from "@/components/home/Brands";
import { Products } from "@/components/home/Products";
import { WhySpaceCraft } from "@/components/home/WhySpaceCraft";
import { Reviews } from "@/components/home/Reviews";
import { Work } from "@/components/home/Work";
import { About } from "@/components/home/About";
import { Location } from "@/components/home/Location";
import { Enquiry } from "@/components/home/Enquiry";
import { site } from "@/lib/site";
import { getCatalog, getProjects, getReviewsAndCounter, getSiteImages } from "@/lib/shop";
import { getGoogleListing } from "@/lib/google-reviews";
import { coverImage } from "@/lib/shop-types";
import type { Category, Swatch } from "@/lib/catalog";
import type { BrandTeaser } from "@/components/home/Brands";

const neutral: Swatch = { kind: "panel", base: "#c9ced3", shade: "#a3aab2", light: "#e9ecef" };

// Structured data helps Google understand the business. Only confirmed facts.
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "HomeGoodsStore",
  name: site.fullName,
  description: site.description,
  telephone: "+918882226272",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Lucknow",
    addressRegion: "Uttar Pradesh",
    addressCountry: "IN",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: site.location.coordinates[1],
    longitude: site.location.coordinates[0],
  },
  hasMap: site.location.mapsUrl,
  openingHours: "Mo-Su 09:00-21:00",
};

export default async function HomePage() {
  const [catalog, projects, siteImages, social, google] = await Promise.all([getCatalog(), getProjects(), getSiteImages(), getReviewsAndCounter(), getGoogleListing()]);

  // "Why Space Craft" block photos: uploaded in admin, else one of our own category photos.
  const whyFallback = ["wall-panels", "laminates", "charcoal-panels", "louvers"];
  const whyPhotos = whyFallback.map(
    (slug, i) => siteImages[`why-${i + 1}`] ?? catalog.categories.find((c) => c.slug === slug)?.imageUrl ?? null,
  );

  // Categories from the database, shaped for the animated sample-board stack.
  const categories: Category[] = catalog.categories.map((c) => {
    const { looks, ...swatch } = c.swatch ?? { ...neutral, looks: [] };
    return { slug: c.slug, name: c.name, blurb: c.blurb, imageUrl: c.imageUrl, swatch: swatch as Swatch, variants: looks ?? [] };
  });

  // Each brand with the categories and a few products it has in the shop.
  const brands: BrandTeaser[] = catalog.brands
    .map((b) => {
      const items = catalog.products.filter((p) => p.brand?.slug === b.slug);
      // Spread the photos across the brand's products: one design from each, then the next, and so on.
      const perProduct = items.map((p) =>
        p.variants
          .filter((v) => v.thumbUrl ?? v.imageUrl)
          .map((v) => ({ url: (v.thumbUrl ?? v.imageUrl)!, alt: `${p.name}, ${v.label}`, href: `/products/${p.slug}` })),
      );
      const photos: BrandTeaser["photos"] = [];
      for (let k = 0; photos.length < 4 && perProduct.some((l) => l[k]); k++) {
        for (const list of perProduct) if (list[k] && photos.length < 4) photos.push(list[k]);
      }
      if (!photos.length) {
        for (const p of items) {
          const c = coverImage(p);
          if (c && photos.length < 4) photos.push({ url: c.url, alt: p.name, href: `/products/${p.slug}` });
        }
      }
      return {
        slug: b.slug,
        name: b.name,
        logoUrl: b.logoUrl,
        isSample: b.isSample,
        categoryNames: [...new Set(items.map((p) => p.category.name))],
        productCount: items.length,
        photos,
        swatch: items[0]?.swatch ?? items[0]?.category.swatch ?? null,
      };
    })
    .filter((b) => b.productCount > 0);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Hero />
      <Categories categories={categories} />
      <Brands brands={brands} />
      <Products />
      <WhySpaceCraft photos={whyPhotos} />
      <Reviews reviews={social.reviews} stats={social.stats} counter={social.counter} google={google} />
      <Work projects={projects} />
      <About logoUrl={siteImages["about-logo"]} />
      <Location />
      <Enquiry />
    </>
  );
}
