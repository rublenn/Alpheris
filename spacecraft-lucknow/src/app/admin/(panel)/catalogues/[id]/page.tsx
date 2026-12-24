import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { deleteCatalogue, saveCatalogue } from "@/actions/admin";
import { ActionButton, AdminForm } from "@/components/admin/AdminForm";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { PdfUploader } from "@/components/admin/PdfUploader";
import { AdminHeader, Check, Field, TextArea, card } from "@/components/admin/ui";

export default async function EditCatalogue({ params }: PageProps<"/admin/catalogues/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { data: c } = await adminDb().from("catalogues").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();

  return (
    <>
      <AdminHeader title={c.title} back={{ href: "/admin/catalogues", label: "Catalogues" }} />
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <section className={card}>
          <AdminForm action={saveCatalogue} className="space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <Field label="Title" name="title" required defaultValue={c.title} />
            <TextArea label="Short note (optional)" name="description" defaultValue={c.description} rows={3} />
            <Field label="Display order" name="sort_order" type="number" defaultValue={c.sort_order} />
            <Check label="Show on website" name="is_active" defaultChecked={c.is_active} />
          </AdminForm>
        </section>
        <div className="space-y-8">
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">PDF file</h2>
            {c.file_url ? (
              <p className="mt-3 text-[13px] text-ink">
                Uploaded ({((c.file_size ?? 0) / 1048576).toFixed(1)} MB).{" "}
                <a href={c.file_url} target="_blank" rel="noopener noreferrer" className="text-accent-deep underline">Open PDF</a>
              </p>
            ) : (
              <p className="mt-3 text-[13px] text-muted">No PDF yet. The catalogue shows on the website once a PDF is uploaded.</p>
            )}
            <div className="mt-4">
              <PdfUploader catalogueId={c.id} hasFile={!!c.file_url} />
            </div>
          </section>
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Cover photo (optional)</h2>
            {c.cover_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.cover_url} alt="" className="mt-4 aspect-[3/4] w-40 object-cover" />
            ) : (
              <p className="mt-3 text-[13px] text-muted">A photo of the catalogue&apos;s front page makes the download card look better.</p>
            )}
            <div className="mt-4">
              <ImageUploader target={{ kind: "catalogue", id: c.id }} multiple={false} label={c.cover_url ? "Replace cover" : "Upload cover"} />
            </div>
          </section>
          <section className={card}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Delete</h2>
            <div className="mt-4">
              <ActionButton action={deleteCatalogue} fields={{ id: c.id }} label="Delete catalogue" confirmText={`Delete “${c.title}”?`} variant="danger" />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
