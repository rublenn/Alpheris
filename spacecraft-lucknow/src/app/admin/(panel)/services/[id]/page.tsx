import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { deleteService, removeServiceImage, saveService } from "@/actions/admin";
import { ActionButton, AdminForm } from "@/components/admin/AdminForm";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminHeader, Check, Field, TextArea, card } from "@/components/admin/ui";

export default async function EditService({ params }: PageProps<"/admin/services/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { data: s } = await adminDb().from("services").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();

  return (
    <>
      <AdminHeader title={s.name} back={{ href: "/admin/services", label: "Services" }} />
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <section className={card}>
          <AdminForm action={saveService} className="space-y-4">
            <input type="hidden" name="id" value={s.id} />
            <Field label="Name" name="name" required defaultValue={s.name} />
            <Field label="URL name" name="slug" defaultValue={s.slug} hint="Used in links like /services#modular-kitchen." />
            <TextArea label="Short description" name="summary" defaultValue={s.summary} rows={4} />
            <TextArea label="What it includes (one point per line)" name="includes" defaultValue={(s.includes ?? []).join("\n")} rows={6} />
            <Field label="Display order" name="sort_order" type="number" defaultValue={s.sort_order} />
            <Check label="Show on website" name="is_active" defaultChecked={s.is_active} />
          </AdminForm>
        </section>
        <div className="space-y-8">
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Photo</h2>
            {s.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.image_url} alt="" className="mt-4 aspect-[16/9] w-full object-cover" />
            ) : (
              <p className="mt-3 text-[13px] text-muted">No photo, an illustrated texture is shown instead. A wide (landscape) photo works best.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <ImageUploader target={{ kind: "service", id: s.id }} multiple={false} label={s.image_url ? "Replace photo" : "Upload photo"} />
              {s.image_url && <ActionButton action={removeServiceImage} fields={{ id: s.id }} label="Remove photo" confirmText="Remove this photo?" variant="danger" />}
            </div>
          </section>
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Delete</h2>
            <div className="mt-4">
              <ActionButton action={deleteService} fields={{ id: s.id }} label="Delete service" confirmText={`Delete “${s.name}”?`} variant="danger" />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
