import type { ReviewStats } from "@/lib/shop";
import type { GoogleListing } from "@/lib/google-reviews";

function Stars({ rating, size = 18 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, rating - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }} aria-hidden="true">
            <svg width={size} height={size} viewBox="0 0 20 20" className="absolute inset-0 fill-line">
              <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
            </svg>
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <svg width={size} height={size} viewBox="0 0 20 20" className="fill-gold">
                <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
              </svg>
            </span>
          </span>
        );
      })}
    </span>
  );
}

const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);

/**
 * Rating summary as bars: the average and total on the left, and one bar per star
 * level (5★ to 1★) on the right. When the Google listing is connected, its rating
 * and review count are added to the totals and shown as their own line.
 * Server-rendered, plain CSS: no JavaScript in the browser.
 */
export function ReviewBars({ stats, google }: { stats: ReviewStats; google: GoogleListing | null }) {
  const g = google && google.count > 0 ? google : null;
  const count = stats.count + (g?.count ?? 0);
  if (!count) return null;
  const average = (stats.average * stats.count + (g ? g.rating * g.count : 0)) / count;
  const max = Math.max(1, ...stats.breakdown);

  return (
    <div className="grid gap-8 border border-line bg-white p-6 sm:p-8 md:grid-cols-[minmax(0,240px)_1fr] md:items-center md:gap-12">
      <div className="text-center md:border-r md:border-line md:pr-12 md:text-left">
        <p className="font-display text-[4rem] leading-none text-ink">{average.toFixed(1)}</p>
        <div className="mt-3 flex justify-center md:justify-start">
          <Stars rating={average} size={20} />
        </div>
        <p className="mt-3 text-[14px] text-muted">
          Based on {fmt(count)} review{count === 1 ? "" : "s"}
        </p>
        {g && (
          <a
            href={g.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 border border-line px-3 py-1.5 text-[12px] text-ink hover:border-ink"
          >
            <b>{g.rating.toFixed(1)}★</b> Google · {fmt(g.count)} review{g.count === 1 ? "" : "s"}
          </a>
        )}
      </div>

      {stats.count > 0 ? (
        <ul className="space-y-3" aria-label="Reviews on this website by star rating">
          {stats.breakdown.map((n, i) => (
            <li key={i} className="grid grid-cols-[2.6rem_1fr_2.4rem] items-center gap-3 text-[13px]">
              <span className="font-semibold text-ink">{5 - i} ★</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-beige">
                <span className="block h-full rounded-full bg-gradient-to-r from-gold to-gold-light" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums text-muted">{fmt(n)}</span>
            </li>
          ))}
          <li className="pt-1 text-[12px] text-muted">Star split of reviews written on this website{g ? "; Google does not share its split." : "."}</li>
        </ul>
      ) : (
        <p className="text-[14px] text-muted">Rating from Google. Bought from us? Add your review below.</p>
      )}
    </div>
  );
}
