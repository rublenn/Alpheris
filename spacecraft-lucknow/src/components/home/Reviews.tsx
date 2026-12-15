import type { SiteCounter, SiteReview } from "@/lib/shop";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Reveal } from "@/components/ui/Reveal";
import { UnitsDial } from "./UnitsDial";
import { WriteReview } from "./WriteReview";

function Stars({ rating, size = 15 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={i <= Math.round(rating) ? "fill-ink" : "fill-line"}>
          <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
        </svg>
      ))}
    </span>
  );
}

const when = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) : "");

/** "What customers say": review cards, the units-sold dial, and a form for customers to add their own review. */
export function Reviews({ reviews, counter }: { reviews: SiteReview[]; counter: SiteCounter | null }) {
  const average = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : 0;

  return (
    <section id="reviews" className="relative py-24 lg:py-32">
      <div className="shell">
        <SectionHeader eyebrow="Customer reviews" title="What our *customers say.*">
          {reviews.length > 0 ? (
            <span className="flex items-center gap-3">
              <Stars rating={average} size={18} />
              <span>
                <b className="text-ink">{average.toFixed(1)}</b> / 5 from {reviews.length} review{reviews.length === 1 ? "" : "s"}
              </span>
            </span>
          ) : (
            "Bought from us? Tell others how it went."
          )}
        </SectionHeader>

        <div className={`grid gap-10 ${counter || reviews.length ? "mt-12" : ""} ${counter && reviews.length ? "lg:grid-cols-[300px_1fr] lg:items-start" : ""}`}>
          {counter && (
            <Reveal className="border border-line bg-white/60 px-6 py-10">
              <UnitsDial value={counter.value} label={counter.label || "Units sold till date"} note={counter.note} />
            </Reveal>
          )}

          {reviews.length > 0 && (
            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
              {reviews.slice(0, 9).map((r, i) => (
                <Reveal key={r.id} delay={i * 0.04} className="w-[82%] shrink-0 snap-start sm:w-auto">
                  <figure className="flex h-full flex-col border border-line bg-white p-6">
                    <Stars rating={r.rating} />
                    <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-ink">&ldquo;{r.body}&rdquo;</blockquote>
                    <figcaption className="mt-5 border-t border-line pt-4 text-[13px]">
                      <span className="font-semibold text-ink">{r.name}</span>
                      {r.place && <span className="text-muted"> · {r.place}</span>}
                      {(r.source || r.date) && (
                        <span className="mt-0.5 block text-[12px] text-muted">{[r.source, when(r.date)].filter(Boolean).join(" · ")}</span>
                      )}
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          )}
        </div>

        <div className="mt-8">
          <WriteReview first={!reviews.length} />
        </div>
      </div>
    </section>
  );
}
