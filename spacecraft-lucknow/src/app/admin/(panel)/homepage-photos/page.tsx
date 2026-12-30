import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { resetSiteImage, saveSocialLinks } from "@/actions/admin";
import { ActionButton, AdminForm } from "@/components/admin/AdminForm";
import { SOCIAL_KEYS } from "@/lib/shop";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminHeader, Field, card } from "@/components/admin/ui";

export const metadata = { title: "Homepage photos" };

const spots: { key: string; title: string; logo?: boolean }[] = [
  { key: "why-1", title: "Why PlyMall · One solution" },
  { key: "why-2", title: "Why PlyMall · Expert team" },
  { key: "why-3", title: "Why PlyMall · Quality materials" },
  { key: "why-4", title: "Why PlyMall · Transparent pricing" },
  { key: "about-logo", title: "About PlyMall · Logo", logo: true },
];

/** Background photos for the four "Why PlyMall" blocks, plus the logo in the About section. */
export default async function AdminHomepagePhotos() {
  await requireAdmin();
  const { data } = await adminDb().from("site_images").select("key, image_url");
  const current = Object.fromEntries((data ?? []).map((r) => [r.key, r.image_url as string]));
  const { data: social } = await adminDb().from("site_settings").select("key, value").in("key", Object.values(SOCIAL_KEYS));
  const link = (k: string) => social?.find((r) => r.key === k)?.value ?? "";

  return (
    <>
      <AdminHeader title="Homepage photos" />
      <section className={`${card} mb-8 max-w-2xl`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Facebook &amp; Instagram buttons</h2>
        <p className="mt-2 text-[13px] text-muted">
          Paste your page links. Round Facebook and Instagram buttons then show above the WhatsApp button on every page. Leave a box empty to hide that button.
        </p>
        <AdminForm action={saveSocialLinks} className="mt-4">
          <Field label="Facebook page link" name="facebook" defaultValue={link(SOCIAL_KEYS.facebook)} placeholder="https://www.facebook.com/yourpage" />
          <Field label="Instagram page link" name="instagram" defaultValue={link(SOCIAL_KEYS.instagram)} placeholder="https://www.instagram.com/yourpage" />
        </AdminForm>
      </section>
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        Background photos for the four &ldquo;Why PlyMall&rdquo; blocks, and the logo shown in the &ldquo;About PlyMall&rdquo; section. Until you upload one, the default is used. Use
        only photos you own or free-licence photos (for example from Unsplash or Pexels).
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        {spots.map((s) => (
          <section key={s.key} className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{s.title}</h2>
            {current[s.key] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current[s.key]} alt="" className={`mt-4 w-full ${s.logo ? "aspect-square max-w-[220px] bg-[#1d1e22] object-contain" : "aspect-[4/3] object-cover"}`} />
            ) : (
              <p className="mt-3 text-[13px] text-muted">{s.logo ? "Using the default PlyMall logo." : "Using the default category photo."}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <ImageUploader target={{ kind: "site", id: s.key }} multiple={false} label={current[s.key] ? (s.logo ? "Replace logo" : "Replace photo") : s.logo ? "Upload logo" : "Upload photo"} />
              {current[s.key] && <ActionButton action={resetSiteImage} fields={{ key: s.key }} label="Use default" confirmText="Go back to the default photo?" variant="danger" />}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
