import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { resetSiteImage } from "@/actions/admin";
import { ActionButton } from "@/components/admin/AdminForm";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminHeader, card } from "@/components/admin/ui";

export const metadata = { title: "Homepage photos" };

const spots = [
  { key: "why-1", title: "Why Space Craft · 01 One solution" },
  { key: "why-2", title: "Why Space Craft · 02 Expert team" },
  { key: "why-3", title: "Why Space Craft · 03 Quality materials" },
  { key: "why-4", title: "Why Space Craft · 04 Transparent pricing" },
];

/** Background photos for the four "Why Space Craft" blocks on the homepage. */
export default async function AdminHomepagePhotos() {
  await requireAdmin();
  const { data } = await adminDb().from("site_images").select("key, image_url");
  const current = Object.fromEntries((data ?? []).map((r) => [r.key, r.image_url as string]));

  return (
    <>
      <AdminHeader title="Homepage photos" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        Background photos for the four &ldquo;Why Space Craft&rdquo; blocks. Until you upload one, a photo from your categories is used. Use
        only photos you own or free-licence photos (for example from Unsplash or Pexels).
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        {spots.map((s) => (
          <section key={s.key} className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{s.title}</h2>
            {current[s.key] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current[s.key]} alt="" className="mt-4 aspect-[4/3] w-full object-cover" />
            ) : (
              <p className="mt-3 text-[13px] text-muted">Using the default category photo.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <ImageUploader target={{ kind: "site", id: s.key }} multiple={false} label={current[s.key] ? "Replace photo" : "Upload photo"} />
              {current[s.key] && <ActionButton action={resetSiteImage} fields={{ key: s.key }} label="Use default" confirmText="Go back to the default photo?" variant="danger" />}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
