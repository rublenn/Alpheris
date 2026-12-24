"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitReview } from "@/actions/reviews";
import { inputClass, labelClass } from "@/components/shop/bits";

/** "Write a review" button that opens a short form. */
export function WriteReview({ first }: { first: boolean }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  const startedAt = useRef(0);
  const router = useRouter();

  if (msg.ok)
    return (
      <p role="status" className="border border-emerald-600/40 bg-white p-4 text-[14px] text-emerald-700">
        {msg.ok}
      </p>
    );

  if (!open)
    return (
      <button
        type="button"
        onClick={() => {
          startedAt.current = Date.now();
          setOpen(true);
        }}
        className="h-12 border border-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink transition-colors hover:bg-ink hover:text-ivory"
      >
        {first ? "Be the first to write a review" : "Write a review"}
      </button>
    );

  return (
    <form
      className="grid gap-4 border border-line bg-white p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (!rating) return setMsg({ error: "Please choose 1 to 5 stars." });
        start(async () => {
          const res = await submitReview({
            name: String(fd.get("name") ?? ""),
            place: String(fd.get("place") ?? ""),
            body: String(fd.get("body") ?? ""),
            website: String(fd.get("website") ?? ""),
            rating,
            startedAt: startedAt.current,
          });
          setMsg(res);
          if ("ok" in res) router.refresh();
        });
      }}
    >
      <div>
        <span className={labelClass}>Your rating</span>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="p-0.5"
            >
              <svg width="30" height="30" viewBox="0 0 20 20" aria-hidden="true" className={n <= (hover || rating) ? "fill-ink" : "fill-line"}>
                <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="rv-name" className={labelClass}>Your name</label>
          <input id="rv-name" name="name" required minLength={2} maxLength={60} autoComplete="name" className={inputClass} />
        </div>
        <div>
          <label htmlFor="rv-place" className={labelClass}>Area (optional)</label>
          <input id="rv-place" name="place" maxLength={60} placeholder="Gomti Nagar" className={inputClass} />
        </div>
      </div>
      <div>
        <label htmlFor="rv-body" className={labelClass}>Your review</label>
        <textarea id="rv-body" name="body" required minLength={10} maxLength={600} rows={4} placeholder="What did you buy, and how was your experience?" className={`${inputClass} h-auto py-3`} />
      </div>
      {/* Spam trap: hidden from people, bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
      <p className="text-[12px] text-muted">Your name, area and review will be shown publicly on this website.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className="h-12 bg-ink px-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-ivory transition-opacity disabled:opacity-50">
          {busy ? "Sending…" : "Post review"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-[13px] text-muted hover:text-ink">Cancel</button>
        {msg.error && <p role="alert" className="text-[13px] text-red-700">{msg.error}</p>}
      </div>
    </form>
  );
}
