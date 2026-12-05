import { Button } from "@/components/ui/Button";
import { OpenDesignOffer } from "@/components/home/DesignOffer";
import { Room3D } from "@/components/home/Room3D";
import { site, whatsappLink } from "@/lib/site";

/**
 * Homepage hero, built for phones first: headline, then the free 3D design
 * offer with a live 3D room, then the shop buttons and details.
 */
export function Hero() {
  return (
    <section className="studio relative overflow-hidden">
      <div className="shell relative flex min-h-[calc(100svh-58px)] flex-col pt-[88px] lg:pt-[72px]">
        <div className="grid flex-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="relative z-10 lg:col-span-6 lg:pr-6">
            <p className="eyebrow flex items-center gap-3">
              <span className="metal-line h-px w-8" />
              {site.storeName} · Lucknow
            </p>

            <h1 className="display mt-4 text-[clamp(2.6rem,6vw,5.8rem)] sm:mt-6">
              Materials that shape <span className="metal-text italic">remarkable</span> spaces.
            </h1>

            <p className="mt-6 hidden max-w-xl text-[17px] leading-relaxed text-muted sm:block">
              Louvers, wall panels, laminates, UV marble, plywood, doors and hardware — curated for homes and
              commercial spaces across Lucknow.
            </p>

            <div className="mt-7 hidden flex-wrap gap-3 lg:flex">
              <Button href="/search">Shop materials</Button>
              <Button
                variant="outline"
                external
                href={whatsappLink("Hello Space Craft, I would like to enquire about your materials.")}
              >
                WhatsApp us
              </Button>
            </div>
          </div>

          {/* Free 3D design offer */}
          <div className="relative z-10 lg:col-span-6">
            <div className="panel overflow-hidden">
              <div className="relative border-b border-line">
                <Room3D />
                <span className="pointer-events-none absolute left-4 top-4 bg-ink px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white">
                  Free 3D design
                </span>
                <span className="pointer-events-none absolute bottom-3 right-4 text-[11px] text-muted">Sample 3D model · drag to turn</span>
              </div>
              <div className="p-5 sm:p-7">
                <p className="display text-[clamp(1.55rem,4.6vw,2.3rem)] leading-[1.05]">
                  See how your home will look <span className="metal-text italic">before</span> actually making it.
                </p>
                <OpenDesignOffer className="btn-graphite mt-5 flex w-full items-center justify-center gap-3 py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-opacity hover:opacity-90">
                  Get free 3D interior design
                  <svg width="16" height="10" viewBox="0 0 16 10" fill="none" aria-hidden="true">
                    <path d="M0 5h14M10 1l4 4-4 4" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </OpenDesignOffer>
                <p className="mt-3 text-[12px] leading-relaxed text-muted">
                  Share your name, number, carpet area and floor plan (if you have one).
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:hidden">
              <Button href="/search" className="justify-center px-4">Shop</Button>
              <Button
                variant="outline"
                external
                className="justify-center px-4"
                href={whatsappLink("Hello Space Craft, I would like to enquire about your materials.")}
              >
                WhatsApp
              </Button>
            </div>
          </div>
        </div>

        {/* Shop details */}
        <div className="relative z-10 pb-6 pt-10">
          <div className="metal-line h-px" />
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 pt-5 text-[12px] sm:grid-cols-4">
            {[
              ["Find us", "Near Phoenix Palassio, Lucknow"],
              ["Hours", site.hours],
              ["Open", "All 7 days"],
              ["Delivery", "Across Lucknow"],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="font-semibold uppercase tracking-[0.22em] text-muted">{term}</dt>
                <dd className="mt-1 text-[14px] text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
