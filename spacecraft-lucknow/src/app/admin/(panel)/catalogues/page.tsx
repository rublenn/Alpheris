import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { saveCatalogue } from "@/actions/admin";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminHeader, Check, Field, Pill, TextArea, card } from "@/components/admin/ui";

export const metadata = { title: "Catalogues" };

/** PDF catalogues visitors can download from the Catalogue page and the header menu. */
export default async function AdminCatalogues() {
  await requireAdmin();
  const { data } = await adminDb()
    .from("catalogues")
    .select("id, title, file_url, file_size, sort_order, is_active")
    .order("sort_order")
    .order("created_at", { ascending: false });
  const list = data ?? [];

  return (
    <>
      <AdminHeader title="Catalogues" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        PDF catalogues shown on the website&apos;s Catalogue page with a Download button. A catalogue shows only once its PDF is uploaded and
        &ldquo;Show on website&rdquo; is ticked.
      </p>
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        {list.length ? (
          <div className="overflow-x-auto border border-line">
            <table className="w-full min-w-[520px] text-left text-[14px]">
              <thead className="bg-beige text-[11px] uppercase tracking-[0.14em] text-muted">
                <tr><th className="p-3">Order</th><th className="p-3">Title</th><th className="p-3">PDF</th><th className="p-3">Shown</th><th className="p-3" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 text-muted">{c.sort_order}</td>
                    <td className="p-3">{c.title}</td>
                    <td className="p-3 text-[13px]">{c.file_url ? `${((c.file_size ?? 0) / 1048576).toFixed(1)} MB` : <span className="text-muted">Not uploaded</span>}</td>
                    <td className="p-3">{c.is_active && c.file_url ? <Pill tone="good">On website</Pill> : <Pill>Hidden</Pill>}</td>
                    <td className="p-3 text-right"><Link href={`/admin/catalogues/${c.id}`} className="text-accent-deep hover:underline">Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border border-dashed border-line p-6 text-[14px] text-muted">No catalogues yet. Add your first one on the right.</p>
        )}
        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Add a catalogue</h2>
          <AdminForm action={saveCatalogue} submitLabel="Add, then upload PDF" className="mt-4 space-y-4">
            <Field label="Title" name="title" required placeholder="e.g. Asian Laminates 2026" />
            <TextArea label="Short note (optional)" name="description" rows={2} placeholder="e.g. 300+ laminate designs, 0.8 mm and 1 mm" />
            <Field label="Display order" name="sort_order" type="number" defaultValue={list.length + 1} />
            <Check label="Show on website" name="is_active" defaultChecked />
          </AdminForm>
        </section>
      </div>
    </>
  );
}
