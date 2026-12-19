import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { deleteReview, saveCounter, saveReview, saveReviewSettings } from "@/actions/admin";
import { ActionButton, AdminForm } from "@/components/admin/AdminForm";
import { AdminHeader, Check, Field, Pill, card, inputClass, labelClass } from "@/components/admin/ui";
import { GooglePlacePicker } from "@/components/admin/GooglePlacePicker";
import { PLACE_SETTING, getGoogleListing, googleConfigured } from "@/lib/google-reviews";

export const metadata = { title: "Reviews & units sold" };

type Review = {
  id: string;
  name: string;
  place: string;
  rating: number;
  body: string;
  source: string;
  review_date: string | null;
  sort_order: number;
  is_active: boolean;
  from_customer: boolean;
};

function ReviewFields({ r, prefix }: { r?: Review; prefix: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field idPrefix={prefix} label="Customer name" name="name" defaultValue={r?.name} required placeholder="Rahul Verma" />
      <Field idPrefix={prefix} label="Area / city" name="place" defaultValue={r?.place} placeholder="Gomti Nagar, Lucknow" />
      <div>
        <label htmlFor={`${prefix}rating`} className={labelClass}>Stars</label>
        <select id={`${prefix}rating`} name="rating" defaultValue={String(r?.rating ?? 5)} className={`${inputClass} h-11`}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}
        </select>
      </div>
      <Field idPrefix={prefix} label="Where the review came from" name="source" defaultValue={r?.source} placeholder="Google, shop visit, WhatsApp…" />
      <div className="sm:col-span-2">
        <label htmlFor={`${prefix}body`} className={labelClass}>Review</label>
        <textarea id={`${prefix}body`} name="body" rows={3} maxLength={600} required defaultValue={r?.body} className={`${inputClass} h-auto py-3`} />
      </div>
      <Field idPrefix={prefix} label="Date" name="review_date" type="date" defaultValue={r?.review_date} />
      <Field idPrefix={prefix} label="Order (small number = first)" name="sort_order" inputMode="numeric" defaultValue={r?.sort_order ?? 0} />
      <div className="sm:col-span-2">
        <Check label="Show on website" name="is_active" defaultChecked={r?.is_active ?? true} />
      </div>
    </div>
  );
}

/** Homepage reviews and the "units sold till date" dial. */
export default async function AdminReviews() {
  await requireAdmin();
  const db = adminDb();
  const [{ data: reviews }, { data: counter }, { data: setting }, { data: place }] = await Promise.all([
    db.from("site_reviews").select("*").order("sort_order").order("created_at", { ascending: false }),
    db.from("site_counters").select("*").eq("key", "units-sold").maybeSingle(),
    db.from("site_settings").select("value").eq("key", "reviews-auto-publish").maybeSingle(),
    db.from("site_settings").select("value").eq("key", PLACE_SETTING).maybeSingle(),
  ]);
  const placeId = place?.value ?? "";
  const hasKey = googleConfigured();
  // Same hourly cached result the homepage uses, so opening admin costs no extra Google request.
  const listing = hasKey && placeId ? await getGoogleListing() : null;
  const googleError = hasKey && placeId && !listing ? "Google did not answer just now. Google reviews stay hidden on the homepage until it does." : "";
  const auto = (setting?.value ?? "on") === "on";

  return (
    <>
      <AdminHeader title="Reviews & units sold" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        These show in the &ldquo;Customer reviews&rdquo; section of the homepage. Customers can also write their own review from the homepage. Add genuine reviews only
        (for example copied from Google or written by a customer, with their permission), and a true number of units sold.
      </p>

      <section className={`${card} mb-8`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Units sold till date (plywood stack)</h2>
        <p className="mt-2 text-[13px] text-muted">Shop and website together. Shown as a plywood stack next to the reviews stack on the homepage.</p>
        <AdminForm action={saveCounter} className="mt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field idPrefix="c-" label="Units sold" name="value" inputMode="numeric" required defaultValue={counter?.value ?? 0} placeholder="42500" />
            <Field idPrefix="c-" label="Heading" name="label" defaultValue={counter?.label ?? "Units sold till date"} />
            <Field idPrefix="c-" label="Small line under it (optional)" name="note" defaultValue={counter?.note} placeholder="Sheets, panels and fittings since 2015" />
          </div>
          <div className="mt-4"><Check label="Show units sold on the website" name="is_active" defaultChecked={counter?.is_active ?? false} /></div>
        </AdminForm>
      </section>

      <section className={`${card} mb-8`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Google reviews</h2>
        <p className="mt-2 text-[13px] text-muted">
          Shows your real Google rating, total number of Google reviews and up to 5 reviews that Google picks, with a link to all of them on Google Maps.
          They refresh from Google about once an hour and cannot be edited here.
        </p>
        {!hasKey ? (
          <p className="mt-4 border border-amber-500/40 bg-amber-50 p-4 text-[13px] text-amber-900">
            Not set up yet: add your Google API key in Netlify as <b>GOOGLE_MAPS_API_KEY</b> (Site configuration → Environment variables), then deploy once.
          </p>
        ) : (
          <>
            {listing && (
              <p className="mt-4 flex flex-wrap items-center gap-3 text-[14px]">
                <Pill tone="good">Connected</Pill>
                <b>{listing.name}</b>
                <span className="text-muted">
                  {listing.rating.toFixed(1)} ★ from {listing.count} Google reviews · {listing.reviews.length} shown
                </span>
              </p>
            )}
            {googleError && <p className="mt-4 text-[13px] text-red-700">{googleError}</p>}
            {!placeId && <p className="mt-4 text-[13px] text-muted">Search for your shop below and choose the right listing.</p>}
            <GooglePlacePicker current={placeId} />
          </>
        )}
      </section>

      <section className={`${card} mb-8`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Reviews written by customers on the website</h2>
        <p className="mt-2 text-[13px] text-muted">
          Customers can post a review from the homepage. Each phone or computer can send at most 3 a day, and reviews with web links are refused.
          You can hide or delete any review below.
        </p>
        <AdminForm action={saveReviewSettings} className="mt-4">
          <Check label="Show customer reviews on the website immediately (untick to check them here first)" name="auto" defaultChecked={auto} />
        </AdminForm>
      </section>

      <section className={`${card} mb-8`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Add a review</h2>
        <AdminForm action={saveReview} submitLabel="Add review" resetOnSuccess className="mt-4">
          <ReviewFields prefix="new-" />
        </AdminForm>
      </section>

      <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        Reviews ({reviews?.length ?? 0})
      </h2>
      <div className="grid gap-4">
        {((reviews ?? []) as Review[]).map((r) => (
          <details key={r.id} className={card}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              <span className="text-ink">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span>
              <span className="font-semibold">{r.name}</span>
              {r.place && <span className="text-[13px] text-muted">{r.place}</span>}
              {r.is_active ? <Pill tone="good">Shown</Pill> : <Pill tone="warn">Hidden</Pill>}
              {r.from_customer && <Pill tone="gold">From website</Pill>}
              <span className="w-full truncate text-[13px] text-muted">{r.body}</span>
            </summary>
            <div className="mt-5 border-t border-line pt-5">
              <AdminForm action={saveReview}>
                <ReviewFields r={r} prefix={`${r.id}-`} />
              </AdminForm>
              <div className="mt-4">
                <ActionButton action={deleteReview} fields={{ id: r.id }} label="Delete review" confirmText={`Delete the review by ${r.name}?`} variant="danger" />
              </div>
            </div>
          </details>
        ))}
        {!reviews?.length && <p className="text-[14px] text-muted">No reviews yet.</p>}
      </div>
    </>
  );
}
