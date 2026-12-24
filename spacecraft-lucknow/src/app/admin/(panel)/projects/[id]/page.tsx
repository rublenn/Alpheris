import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { deleteProject, saveProject } from "@/actions/admin";
import { ActionButton, AdminForm } from "@/components/admin/AdminForm";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminHeader, Check, Field, TextArea, card } from "@/components/admin/ui";

export default async function EditProject({ params }: PageProps<"/admin/projects/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { data: p } = await adminDb().from("projects").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();

  return (
    <>
      <AdminHeader title={p.title} back={{ href: "/admin/projects", label: "Projects" }} />
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <section className={card}>
          <AdminForm action={saveProject} className="space-y-4">
            <input type="hidden" name="id" value={p.id} />
            <Field label="Title" name="title" required defaultValue={p.title} />
            <Field label="Location (optional)" name="location" defaultValue={p.location} />
            <TextArea label="Short note (optional)" name="description" defaultValue={p.description} rows={3} />
            <Field label="Display order" name="sort_order" type="number" defaultValue={p.sort_order} />
            <Check label="Show on website" name="is_active" defaultChecked={p.is_active} />
          </AdminForm>
        </section>
        <div className="space-y-8">
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Project photo</h2>
            {p.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image_url} alt="" className="mt-4 aspect-[4/5] w-full object-cover" />
            ) : (
              <p className="mt-3 text-[13px] text-muted">No photo yet. The project shows on the website once a photo is added. A tall (portrait) photo looks best.</p>
            )}
            <div className="mt-4">
              <ImageUploader target={{ kind: "project", id: p.id }} multiple={false} label={p.image_url ? "Replace photo" : "Upload photo"} />
            </div>
            <p className="mt-3 text-[12px] text-muted">Use only photos of your own work, and ask the owner before showing their home.</p>
          </section>
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Delete</h2>
            <div className="mt-4">
              <ActionButton action={deleteProject} fields={{ id: p.id }} label="Delete project" confirmText={`Delete “${p.title}”?`} variant="danger" />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
