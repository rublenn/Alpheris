import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { formatINR } from "@/lib/money";
import { AdminHeader, Pill, inputClass } from "@/components/admin/ui";
import { AutoFilterForm } from "@/components/admin/AutoFilterForm";

export const metadata = { title: "Products" };

const PER_PAGE = 50;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export default async function AdminProducts({ searchParams }: PageProps<"/admin/products">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = str(sp.q);
  const category = str(sp.category);
  const sub = str(sp.sub);
  const brand = str(sp.brand);
  const show = str(sp.show);
  const page = Math.max(1, parseInt(str(sp.page) || "1", 10) || 1);
  const db = adminDb();

  const [{ data: categories }, { data: brands }] = await Promise.all([
    db.from("categories").select("id, name, subcategories(id, name, sort_order)").order("sort_order").order("name"),
    db.from("brands").select("id, name").order("name"),
  ]);
  const cats = (categories ?? []) as { id: string; name: string; subcategories: { id: string; name: string; sort_order: number }[] }[];
  const subs = [...(cats.find((c) => c.id === category)?.subcategories ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  let query = db
    .from("products")
    .select(
      "id, name, slug, is_active, is_featured, is_sample, category:categories(name), subcategory:subcategories(name), brand:brands(name), variants(price_paise, sale_price_paise, stock, is_active), product_images(count)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
  if (q) query = query.ilike("name", `%${q.replace(/[%_,()]/g, " ")}%`);
  if (category) query = query.eq("category_id", category);
  if (category && sub === "none") query = query.is("subcategory_id", null);
  else if (category && sub) query = query.eq("subcategory_id", sub);
  if (brand === "none") query = query.is("brand_id", null);
  else if (brand) query = query.eq("brand_id", brand);
  if (show === "hidden") query = query.eq("is_active", false);
  if (show === "visible") query = query.eq("is_active", true);
  const { data: products, count } = await query;
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (over: Record<string, string>) => {
    const u = new URLSearchParams({ q, category, sub, brand, show, page: String(page), ...over });
    for (const [k, v] of [...u.entries()]) if (!v || (k === "page" && v === "1")) u.delete(k);
    const s = u.toString();
    return `/admin/products${s ? `?${s}` : ""}`;
  };
  const sel = `${inputClass} h-10`;

  return (
    <>
      <AdminHeader title="Products">
        <Link href="/admin/products/new" className="flex h-10 items-center bg-accent px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ivory hover:bg-accent-deep">
          + New product
        </Link>
      </AdminHeader>
      <AutoFilterForm className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1.4fr)_1fr_1fr_1fr_0.8fr_auto]">
        <input name="q" type="search" defaultValue={q} placeholder="Search by name…" aria-label="Search by name" className={sel} />
        <select key={`cat-${category}`} name="category" defaultValue={category} aria-label="Category" className={sel}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select key={`sub-${category}-${sub}`} name="sub" defaultValue={sub} aria-label="Subcategory" className={sel} disabled={!category}>
          <option value="">{category ? "All subcategories" : "Pick a category first"}</option>
          {category && <option value="none">No subcategory</option>}
          {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select key={`brand-${brand}`} name="brand" defaultValue={brand} aria-label="Brand" className={sel}>
          <option value="">All brands</option>
          <option value="none">No brand</option>
          {(brands ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select key={`show-${show}`} name="show" defaultValue={show} aria-label="Status" className={sel}>
          <option value="">Visible + hidden</option>
          <option value="visible">Visible only</option>
          <option value="hidden">Hidden only</option>
        </select>
        <div className="flex gap-2">
          <button className="sr-only">Filter</button>
          {(q || category || brand || show) && (
            <Link href="/admin/products" className="flex h-10 items-center border border-line px-3 text-[12px] text-muted hover:text-ink">Clear</Link>
          )}
        </div>
      </AutoFilterForm>
      {category && subs.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {[{ id: "", name: "All" }, ...subs, { id: "none", name: "No subcategory" }].map((s) => (
            <Link
              key={s.id || "all"}
              href={link({ sub: s.id, page: "1" })}
              className={`border px-3 py-1.5 text-[12px] ${sub === s.id ? "border-accent bg-accent text-ivory" : "border-line text-ink hover:border-ink/40"}`}
            >
              {s.name}
            </Link>
          ))}
        </div>
      )}
      <p className="mb-3 text-[13px] text-muted">
        {total} product{total === 1 ? "" : "s"}
        {total > PER_PAGE && ` · page ${page} of ${pages}`}
      </p>
      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[760px] text-left text-[14px]">
          <thead className="bg-beige text-[11px] uppercase tracking-[0.14em] text-muted">
            <tr>
              <th className="p-3">Product</th><th className="p-3">Category / brand</th><th className="p-3">Price</th>
<th className="p-3">Photos</th><th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(products ?? []).map((p) => {
              const variants = (p.variants ?? []).filter((v) => v.is_active);
              const prices = variants.map((v) => v.sale_price_paise ?? v.price_paise).filter((n): n is number => n != null);
              const lowest = prices.length ? Math.min(...prices) : null;
              const photos = (p.product_images as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <tr key={p.id} className="hover:bg-white">
                  <td className="p-3">
                    <Link href={`/admin/products/${p.id}`} className="text-ink hover:text-accent-deep">{p.name}</Link>
                    <span className="block text-[12px] text-muted">{variants.length} option{variants.length === 1 ? "" : "s"}</span>
                  </td>
                  <td className="p-3 text-muted">
                    {(p.category as unknown as { name: string } | null)?.name}
                    {(p.subcategory as unknown as { name: string } | null)?.name && (
                      <span className="text-[12px]"> › {(p.subcategory as unknown as { name: string }).name}</span>
                    )}
                    <span className="block text-[12px]">{(p.brand as unknown as { name: string } | null)?.name ?? ""}</span>
                  </td>
                  <td className="p-3">{lowest != null ? formatINR(lowest) : <span className="text-muted">On request</span>}</td>
                  <td className="p-3">{photos || <span className="text-muted">0</span>}</td>
                  <td className="space-x-1 p-3">
                    {p.is_active ? <Pill tone="good">Visible</Pill> : <Pill>Hidden</Pill>}
                    {p.is_featured && <Pill tone="gold">⭐ Star</Pill>}
                    {p.is_sample && <Pill tone="warn">Sample</Pill>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!products?.length && <p className="p-6 text-muted">No products found.</p>}
      </div>
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center gap-2 text-[13px]">
          {page > 1 && <Link href={link({ page: String(page - 1) })} className="border border-line px-3 py-1.5 hover:border-ink/40">← Previous</Link>}
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2)
            .map((n, i, arr) => (
              <span key={n} className="flex items-center gap-2">
                {i > 0 && n - arr[i - 1] > 1 && <span className="text-muted">…</span>}
                <Link href={link({ page: String(n) })} aria-current={n === page ? "page" : undefined} className={`border px-3 py-1.5 ${n === page ? "border-accent bg-accent text-ivory" : "border-line hover:border-ink/40"}`}>{n}</Link>
              </span>
            ))}
          {page < pages && <Link href={link({ page: String(page + 1) })} className="border border-line px-3 py-1.5 hover:border-ink/40">Next →</Link>}
        </nav>
      )}
    </>
  );
}
