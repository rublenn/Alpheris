import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { saveProject } from "@/actions/admin";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminHeader, Check, Field, Pill, TextArea, card } from "@/components/admin/ui";

export const metadata = { title: "Projects" };

/** Proof of work: finished projects shown on the homepage. */
export default async function AdminProjects() {
  await requireAdmin();
  const { data: projects } = await adminDb()
    .from("projects")
    .select("id, title, location, image_url, sort_order, is_active")
    .order("sort_order")
    .order("created_at", { ascending: false });
  const list = projects ?? [];

  return (
    <>
      <AdminHeader title="Projects (proof of work)" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        These are the &ldquo;Spaces our materials shaped&rdquo; cards on the homepage. A project shows on the website only when it has a
        photo and &ldquo;Show on website&rdquo; is ticked. If no project is shown, the whole section is hidden.
      </p>
      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        {list.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((p) => (
              <li key={p.id} className="border border-line bg-white">
                <Link href={`/admin/projects/${p.id}`} className="block">
                  <div className="aspect-[4/3] bg-beige">
                    {p.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[12px] text-muted">No photo yet</div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-[14px] text-ink">{p.title}</p>
                    {p.location && <p className="text-[12px] text-muted">{p.location}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                      <span>Order {p.sort_order}</span>
                      {p.is_active && p.image_url ? <Pill tone="good">On website</Pill> : <Pill>Hidden</Pill>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border border-dashed border-line p-6 text-[14px] text-muted">No projects yet. Add your first one on the right.</p>
        )}
        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Add a project</h2>
          <AdminForm action={saveProject} submitLabel="Add project, then add photo" className="mt-4 space-y-4">
            <Field label="Title" name="title" required placeholder="e.g. 3 BHK living room" />
            <Field label="Location (optional)" name="location" placeholder="e.g. Gomti Nagar, Lucknow" />
            <TextArea label="Short note (optional)" name="description" rows={3} placeholder="e.g. WPC louvers and UV marble sheets" />
            <Field label="Display order" name="sort_order" type="number" defaultValue={list.length + 1} />
            <Check label="Show on website" name="is_active" defaultChecked />
          </AdminForm>
        </section>
      </div>
    </>
  );
}
