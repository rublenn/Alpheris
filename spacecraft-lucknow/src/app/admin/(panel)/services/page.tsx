import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { saveService } from "@/actions/admin";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminHeader, Check, Field, Pill, TextArea, card } from "@/components/admin/ui";

export const metadata = { title: "Services" };

/** Interior services shown on the Services page and in the header menu. */
export default async function AdminServices() {
  await requireAdmin();
  const { data } = await adminDb()
    .from("services")
    .select("id, name, slug, image_url, sort_order, is_active")
    .order("sort_order")
    .order("name");
  const list = data ?? [];

  return (
    <>
      <AdminHeader title="Services" />
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[560px] text-left text-[14px]">
            <thead className="bg-beige text-[11px] uppercase tracking-[0.14em] text-muted">
              <tr><th className="p-3">Order</th><th className="p-3">Service</th><th className="p-3">Photo</th><th className="p-3">Shown</th><th className="p-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 text-muted">{s.sort_order}</td>
                  <td className="p-3">{s.name}<span className="block text-[12px] text-muted">/services#{s.slug}</span></td>
                  <td className="p-3">
                    {s.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.image_url} alt="" className="h-10 w-16 object-cover" />
                    ) : (
                      <span className="text-[12px] text-muted">None</span>
                    )}
                  </td>
                  <td className="p-3">{s.is_active ? <Pill tone="good">Visible</Pill> : <Pill>Hidden</Pill>}</td>
                  <td className="p-3 text-right"><Link href={`/admin/services/${s.id}`} className="text-accent-deep hover:underline">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Add a service</h2>
          <AdminForm action={saveService} submitLabel="Add service, then add photo" className="mt-4 space-y-4">
            <Field label="Name" name="name" required placeholder="e.g. False Ceiling" />
            <TextArea label="Short description" name="summary" rows={3} />
            <TextArea label="What it includes (one point per line)" name="includes" rows={4} />
            <Field label="Display order" name="sort_order" type="number" defaultValue={list.length + 1} />
            <Check label="Show on website" name="is_active" defaultChecked />
          </AdminForm>
        </section>
      </div>
    </>
  );
}
