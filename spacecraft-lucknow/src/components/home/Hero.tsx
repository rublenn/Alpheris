import { Button } from "@/components/ui/Button";
import { OpenDesignOffer, RoomSketch } from "@/components/home/DesignOffer";
import { site, whatsappLink } from "@/lib/site";

/** Homepage hero: a calm headline, the free 3D design offer and shop details. No heavy animation. */
export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="blueprint absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      <div className="shell relative flex min-h-[calc(100svh-58px)] flex-col pt-[72px]">
        <div className="grid flex-1 items-center gap-10 lg:grid-cols-12">
          <div className="relative z-10 pt-10 lg:col-span-7 lg:pr-10 lg:pt-0">
            <p className="eyebrow flex items-center gap-4">
              <span className="h-px w-10 bg-accent" />
              {site.fullName} · {site.tagline}
            </p>

            <h1 className="display mt-6 text-[clamp(2.9rem,6.4vw,6.4rem)]">
              Materials that shape <span className="italic text-accent-deep">remarkable</span> spaces.
            </h1>

            <p className="mt-7 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
              Louvers, wall panels, laminates, UV marble sheets, plywood, doors and hardware — a
              curated showroom of interior and architectural materials for homes and commercial
              spaces across Lucknow.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Button href="/#categories">Explore materials</Button>
              <Button
                variant="outline"
                external
                href={whatsappLink("Hello Space Craft, I would like to enquire about your materials.")}
              >
                Enquire on WhatsApp
              </Button>
            </div>
          </div>

          <div className="relative z-10 pb-10 lg:col-span-5 lg:pb-0">
            <div className="border border-line bg-white shadow-[0_24px_60px_-30px_rgba(31,35,40,0.35)]">
              <RoomSketch />
              <div className="p-6 sm:p-8">
                <p className="eyebrow">Free 3D interior design</p>
                <p className="display mt-3 text-[clamp(1.7rem,2.6vw,2.3rem)]">
                  See how your home will look before actually making it.
                </p>
                <OpenDesignOffer className="mt-6 flex w-full items-center justify-center bg-ink py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-accent-deep">
                  Click to get free 3D design
                </OpenDesignOffer>
                <p className="mt-3 text-[12px] text-muted">Share your name, number, carpet area and floor plan (if you have one).</p>
              </div>
            </div>
          </div>
        </div>

        {/* Info strip along the bottom of the hero */}
        <div className="relative z-10 pb-6">
          <div className="h-px bg-line" />
          <dl
           
            className="grid grid-cols-2 gap-x-6 gap-y-4 pt-5 text-[12px] sm:grid-cols-4"
          >
            {[
              ["Find us", "Near Phoenix Palassio, Lucknow"],
              ["Hours", site.hours],
              ["Open", "All 7 days"],
              ["Coordinates", "26.80° N · 80.99° E"],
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
