import type { GoogleListing } from "@/lib/google-reviews";
import { Reveal } from "@/components/ui/Reveal";

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, rating - (i - 1)));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <linearGradient id={`g${i}-${Math.round(fill * 100)}`}>
                <stop offset={fill} stopColor="#f5a623" />
                <stop offset={fill} stopColor="#dadce0" />
              </linearGradient>
            </defs>
            <path fill={`url(#g${i}-${Math.round(fill * 100)})`} d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
          </svg>
        );
      })}
    </span>
  );
}

/** Google's coloured "G", drawn inline (no external request). */
function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);

/**
 * Real Google reviews for the shop, as Google returns them (up to 5, ordered by
 * relevance), with the attribution Google requires: reviewer name, photo and
 * profile link, a "Google Maps" credit, and a link to each review on Google.
 * Server-rendered: no extra JavaScript in the browser.
 */
export function GoogleReviews({ listing }: { listing: GoogleListing }) {
  if (!listing.count && !listing.reviews.length) return null;

  return (
    <div className="mt-12 border border-line bg-white p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <GoogleG size={34} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Google reviews</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[15px] text-ink">
              <b className="font-display text-[1.9rem] font-normal leading-none">{listing.rating.toFixed(1)}</b>
              <Stars rating={listing.rating} size={17} />
              <span className="text-muted">
                {fmt(listing.count)} review{listing.count === 1 ? "" : "s"} on Google
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={listing.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center border border-ink px-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink hover:bg-ink hover:text-white">
            See all on Google
          </a>
          <a href={listing.writeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center bg-ink px-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-white hover:bg-accent-deep">
            Review us on Google
          </a>
        </div>
      </div>

      {listing.reviews.length > 0 && (
        <div className="-mx-5 mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
          {listing.reviews.map((r, i) => (
            <Reveal key={r.id} delay={i * 0.04} className="w-[84%] shrink-0 snap-start sm:w-auto">
              <figure className="flex h-full flex-col border border-line bg-ivory/50 p-5">
                <figcaption className="flex items-center gap-3">
                  {r.authorPhoto ? (
                    // Google's avatar URL; small, lazy, no referrer.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.authorPhoto} alt="" width={36} height={36} loading="lazy" referrerPolicy="no-referrer" className="size-9 rounded-full bg-line object-cover" />
                  ) : (
                    <span className="flex size-9 items-center justify-center rounded-full bg-line text-[14px] font-semibold text-muted">{r.author.charAt(0)}</span>
                  )}
                  <span className="min-w-0">
                    {r.authorUrl ? (
                      <a href={r.authorUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-[14px] font-semibold text-ink hover:underline">
                        {r.author}
                      </a>
                    ) : (
                      <span className="block truncate text-[14px] font-semibold text-ink">{r.author}</span>
                    )}
                    <span className="block text-[12px] text-muted">{r.when}</span>
                  </span>
                </figcaption>
                <div className="mt-3">
                  <Stars rating={r.rating} />
                </div>
                {r.text && <blockquote className="mt-3 line-clamp-6 flex-1 text-[14px] leading-relaxed text-ink">{r.text}</blockquote>}
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-4 text-[12px] font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                    Read on Google
                  </a>
                )}
              </figure>
            </Reveal>
          ))}
        </div>
      )}

      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
        <span className="font-medium text-ink">Google Maps</span>
        <span>· Reviews shown as Google returns them (by relevance). Reviews aren&rsquo;t verified by Google.</span>
      </p>
    </div>
  );
}
