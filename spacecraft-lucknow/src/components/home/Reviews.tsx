import type { ReviewStats, SiteCounter, SiteReview } from "@/lib/shop";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Reveal } from "@/components/ui/Reveal";
import { PlyCounters } from "./PlyCounters";
import { GoogleReviews } from "./GoogleReviews";
import type { GoogleListing } from "@/lib/google-reviews";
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

/** "Building trust, layer by layer": review and units-sold plywood stacks, review cards, and a form for customers to add their own review. */
export function Reviews({ reviews, stats, counter, google = null }: { reviews: SiteReview[]; stats: ReviewStats; counter: SiteCounter | null; google?: GoogleListing | null }) {
  return (
    <section id="reviews" className="relative py-24 lg:py-32">
      <div className="shell">
        <SectionHeader eyebrow="Building trust, layer by layer" title="Every review. *Every sale.* Built strong.">
          {stats.count > 0 ? "Every sheet in a stack stands for a real number of reviews or units sold — the brass plate says how many." : "Bought from us? Tell others how it went."}
        </SectionHeader>

        <Reveal className="mt-12">
          <PlyCounters reviews={stats.count} average={stats.average} units={counter} />
        </Reveal>

        {google && <GoogleReviews listing={google} />}

        <div className={reviews.length ? "mt-12" : ""}>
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
