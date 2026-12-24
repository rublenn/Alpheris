import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { moveStarProduct, setStarProduct } from "@/actions/admin";
import { ActionButton } from "@/components/admin/AdminForm";
import { AdminHeader, card } from "@/components/admin/ui";

export const metadata = { title: "Star products" };

type Row = { id: string; name: string; is_featured: boolean; star_order: number; is_active: boolean; category: { name: string } | null };

/** The homepage "Star products" section: which products, and in what order. */
export default async function AdminStarProducts({ searchParams }: PageProps<"/admin/star-products">) {
  await requireAdmin();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";
  const { data } = await adminDb()
    .from("products")
    .select("id, name, is_featured, star_order, is_active, category:categories(name)")
    .order("name");
  const rows = (data ?? []) as unknown as Row[];
  const stars = rows.filter((p) => p.is_featured).sort((a, b) => a.star_order - b.star_order || a.name.localeCompare(b.name));
  const others = rows.filter((p) => !p.is_featured && (!query || p.name.toLowerCase().includes(query)));

  return (
    <>
      <AdminHeader title="⭐ Star products" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        These products appear in the &ldquo;Star products&rdquo; section on the homepage, in this order (up to 8). If none are chosen,
        the section is hidden. You can also tick &ldquo;Star product&rdquo; on any product&apos;s edit page.
      </p>
      <div className="grid gap-8 xl:grid-cols-2">
        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">On the homepage ({stars.length})</h2>
          {stars.length ? (
            <ol className="mt-4 divide-y divide-line border-y border-line">
              {stars.map((p, i) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="w-6 text-[13px] text-muted">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${p.id}`} className="text-[14px] text-ink hover:underline">{p.name}</Link>
                    <span className="block text-[12px] text-muted">
                      {p.category?.name}
                      {!p.is_active && " · hidden from website"}
                      {i >= 8 && " · beyond the first 8, not shown"}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {i > 0 && <ActionButton action={moveStarProduct} fields={{ id: p.id, dir: "up" }} label="↑" />}
                    {i < stars.length - 1 && <ActionButton action={moveStarProduct} fields={{ id: p.id, dir: "down" }} label="↓" />}
                    <ActionButton action={setStarProduct} fields={{ id: p.id, on: "0" }} label="Remove" variant="danger" />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-[14px] text-muted">No star products yet. Add some from the list.</p>
          )}
        </section>

        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Add a star product</h2>
          <form className="mt-4 flex gap-2">
            <input
              name="q"
              defaultValue={query}
              placeholder="Search products"
              className="h-10 flex-1 border border-line bg-white px-3 text-[14px] outline-none focus:border-ink"
            />
            <button className="h-10 border border-ink px-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink">Search</button>
          </form>
          <ul className="mt-4 max-h-[520px] divide-y divide-line overflow-y-auto border-y border-line">
            {others.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] text-ink">{p.name}</p>
                  <span className="block text-[12px] text-muted">
                    {p.category?.name}
                    {!p.is_active && " · hidden from website"}
                  </span>
                </div>
                <ActionButton action={setStarProduct} fields={{ id: p.id, on: "1" }} label="⭐ Add" />
              </li>
            ))}
            {!others.length && <li className="py-3 text-[14px] text-muted">No products found.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
