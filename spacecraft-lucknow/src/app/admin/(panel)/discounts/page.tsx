import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { DiscountForm } from "@/components/admin/DiscountForm";
import { AdminHeader, card } from "@/components/admin/ui";

export const metadata = { title: "Discounts" };

/** One place for shop-wide or category-wide discounts. Single products are done on their own edit page. */
export default async function AdminDiscounts() {
  await requireAdmin();
  const db = adminDb();
  const [{ data: categories }, { count }] = await Promise.all([
    db.from("categories").select("id, name").order("sort_order").order("name"),
    db.from("variants").select("id", { count: "exact", head: true }).not("sale_price_paise", "is", null),
  ]);

  return (
    <>
      <AdminHeader title="Discounts" />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        Give a % or ₹ discount on the whole shop or on one category in one go. For a single product, open the product and use
        &ldquo;Discount on this product&rdquo;. The website shows the old price crossed out next to the discounted one.
      </p>
      <p className="mb-6 text-[13px] text-muted">Options on sale right now: {count ?? 0}</p>
      <section className={`${card} max-w-2xl`}>
        <DiscountForm scope="all" categories={(categories ?? []) as { id: string; name: string }[]} />
      </section>
    </>
  );
}
