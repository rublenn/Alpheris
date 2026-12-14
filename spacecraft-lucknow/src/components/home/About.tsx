"use client";

import { Reveal, RevealHeading } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { site } from "@/lib/site";

const facts = [
  ["Who we serve", "Homeowners, architects, designers & contractors"],
  ["Where", site.serviceAreas.join(" · ")],
  ["When", `${site.days} · ${site.hours}`],
];

export function About({ logoUrl }: { logoUrl?: string | null }) {
  return (
    <section id="about" className="overflow-hidden bg-white/75 py-24 lg:py-40">
      <div className="shell grid gap-16 lg:grid-cols-12 lg:items-center">
        <div className="relative mx-auto aspect-square w-full max-w-md lg:col-span-5 lg:max-w-none">
          <div data-parallax="6" className="absolute inset-0 overflow-hidden rounded-[28px] bg-[#1d1e22] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.45)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl || "/brand/spacecraft-logo.jpg"}
              alt="Space Craft Interiors logo"
              loading="lazy"
              className="h-full w-full object-contain"
            />
          </div>
          <span aria-hidden="true" className="absolute -right-3 top-[8%] h-24 w-px bg-accent" />
        </div>

        <div className="lg:col-span-6 lg:col-start-7">
          <Reveal>
            <p className="eyebrow flex items-center gap-4">
              About Space Craft
            </p>
          </Reveal>
          <RevealHeading
            text="Designing spaces that reflect *your* lifestyle."
            className="display mt-5 text-[clamp(2.3rem,5vw,4.4rem)]"
          />
          <Reveal delay={0.1}>
            <p className="mt-7 max-w-xl text-[16px] leading-relaxed text-muted">
              Space Craft is an interior and interior-products company based in Lucknow, working
              with residential, commercial and retail spaces. We serve individual homeowners and
              trade customers alike, helping each one find materials that are stylish, functional
              and sensibly priced.
            </p>
          </Reveal>

          <dl className="mt-10 border-t border-line">
            {facts.map(([term, value], i) => (
              <Reveal key={term} delay={0.1 + i * 0.06}>
                <div className="grid grid-cols-3 gap-4 border-b border-line py-4">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">{term}</dt>
                  <dd className="col-span-2 text-[15px] text-ink">{value}</dd>
                </div>
              </Reveal>
            ))}
          </dl>

          <Reveal delay={0.2} className="mt-10">
            <Button href="/#contact" variant="outline">
              Talk to us
            </Button>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
