import Link from "next/link";
import { deleteSubcategory, saveSubcategory } from "@/actions/admin";
import { ActionButton, AdminForm } from "./AdminForm";
import { Field, card } from "./ui";

export type SubRow = { id: string; name: string; slug: string; sort_order: number; products: { count: number }[] };

/** List, rename, reorder, add and delete the subcategories of one category. */
export function SubcategoryManager({ categoryId, subs }: { categoryId: string; subs: SubRow[] }) {
  return (
    <section className={`${card} mt-8`}>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Subcategories ({subs.length})</h2>
      <p className="mt-2 max-w-2xl text-[13px] text-muted">
        Split this category into smaller groups, e.g. Hardware → Padlocks, Hinges, Door handles. Choose a product&apos;s subcategory on
        the product&apos;s edit page. Deleting a subcategory does not delete its products.
      </p>
      {subs.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {subs.map((s) => {
            const n = s.products?.[0]?.count ?? 0;
            return (
              <li key={s.id} className="flex flex-wrap items-end gap-3 py-4">
                <AdminForm action={saveSubcategory} submitLabel="Save" className="flex flex-1 flex-wrap items-end gap-3 [&>div:last-child]:mt-0">
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="category_id" value={categoryId} />
                  <Field idPrefix={`sub-${s.id}-`} label="Name" name="name" required defaultValue={s.name} className="min-w-[180px] flex-1" />
                  <Field idPrefix={`sub-${s.id}-`} label="Order" name="sort_order" type="number" defaultValue={s.sort_order} className="w-24" />
                  <input type="hidden" name="slug" value={s.slug} />
                </AdminForm>
                <div className="flex items-center gap-3 pb-1">
                  <Link href={`/admin/products?category=${categoryId}&sub=${s.id}`} className="text-[13px] text-accent-deep hover:underline">
                    {n} product{n === 1 ? "" : "s"}
                  </Link>
                  <ActionButton
                    action={deleteSubcategory}
                    fields={{ id: s.id }}
                    label="Delete"
                    variant="danger"
                    confirmText={`Delete “${s.name}”? Its ${n} product${n === 1 ? "" : "s"} stay in the category without a subcategory.`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AdminForm action={saveSubcategory} submitLabel="Add subcategory" resetOnSuccess className="mt-6 flex flex-wrap items-end gap-3 [&>div:last-child]:mt-0">
        <input type="hidden" name="category_id" value={categoryId} />
        <Field idPrefix="new-sub-" label="New subcategory" name="name" required placeholder="e.g. Padlocks" className="min-w-[220px] flex-1" />
        <Field idPrefix="new-sub-" label="Order" name="sort_order" type="number" defaultValue={subs.length + 1} className="w-24" />
      </AdminForm>
    </section>
  );
}
