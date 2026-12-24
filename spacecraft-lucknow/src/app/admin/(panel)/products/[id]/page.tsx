import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { deleteImage, deleteProduct, deleteVariant, makeCoverImage } from "@/actions/admin";
import { ActionButton } from "@/components/admin/AdminForm";
import { ApplyPriceForm } from "@/components/admin/ApplyPriceForm";
import { DiscountForm } from "@/components/admin/DiscountForm";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { ProductForm, type ProductRow } from "@/components/admin/ProductForm";
import { VariantForm, type VariantRow } from "@/components/admin/VariantForm";
import { SizePriceTable } from "@/components/admin/SizePriceTable";
import { paiseToRupeesInput } from "@/lib/money";
import { AdminHeader, Pill, card } from "@/components/admin/ui";

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const db = adminDb();
  const [{ data: product }, { data: categories }, { data: brands }, { data: images }, { data: variants }] = await Promise.all([
    db.from("products").select("*").eq("id", id).maybeSingle(),
    db.from("categories").select("id, name, subcategories(id, name, sort_order)").order("sort_order"),
    db.from("brands").select("id, name").order("sort_order"),
    db.from("product_images").select("id, url, alt, sort_order").eq("product_id", id).order("sort_order"),
    db.from("variants").select("*").eq("product_id", id).order("sort_order").order("created_at"),
  ]);
  if (!product) notFound();

  const vs = (variants ?? []) as VariantRow[];
  // Designs with their own photo, colour or finish keep the one-by-one option editor only.
  const tableOk = vs.every((v) => !v.image_url && !v.colour && !v.finish);
  const hasThickness = vs.some((v) => v.thickness);

  return (
    <>
      <AdminHeader title={product.name} back={{ href: "/admin/products", label: "Products" }}>
        <Link href={`/products/${product.slug}`} target="_blank" className="flex h-10 items-center border border-line px-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-ink/40">
          View on site ↗
        </Link>
      </AdminHeader>
      {sp.created && <p className="mb-6 border border-emerald-600/40 p-4 text-[14px] text-emerald-700">Product created. Now add photos and at least one option with a price.</p>}
      {typeof sp.error === "string" && <p role="alert" className="mb-6 text-[14px] text-red-700">{sp.error}</p>}
      {!variants?.length && <p className="mb-6 border border-amber-600/40 p-4 text-[14px] text-amber-700">This product has no options yet, so it is not shown on the website. Add one below.</p>}

      <div className="grid gap-8 2xl:grid-cols-2">
        <section className={card}>
          <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Details</h2>
          <ProductForm product={product as ProductRow} categories={categories ?? []} brands={brands ?? []} />
        </section>

        <section className={card}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Photos</h2>
          <p className="mt-2 text-[13px] text-muted">The first photo is the cover shown in product lists.</p>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {(images ?? []).map((img, i) => (
              <li key={img.id} className="border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.alt} className="aspect-square w-full object-cover" />
                <div className="flex flex-wrap gap-2 p-2">
                  {i === 0 ? <Pill tone="gold">Cover</Pill> : <ActionButton action={makeCoverImage} fields={{ id: img.id, product_id: product.id }} label="Make cover" />}
                  <ActionButton action={deleteImage} fields={{ id: img.id }} label="Delete" confirmText="Delete this photo?" variant="danger" />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <ImageUploader target={{ kind: "product", id: product.id }} />
          </div>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="display text-[2rem]">Options & prices</h2>
        <p className="mt-2 max-w-2xl text-[14px] text-muted">
          Each option is one thing a customer can buy (a size, colour, finish or design), with its own price and photo.
          Every priced option can always be ordered, stock is not tracked.
        </p>
        {tableOk && (
          <details className={`${card} mt-6 border-accent/50`} open={hasThickness}>
            <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-deep">Thickness, size & price table</summary>
            <p className="mb-4 mt-2 text-[13px] text-muted">
              For plywood, boards and doors: add each thickness, then its sizes and rates. On the website the customer picks a thickness first, then a size, and sees that rate.
            </p>
            <SizePriceTable
              key={vs.map((v) => `${v.id}:${v.thickness}:${v.dimensions}:${v.price_paise}:${v.sale_price_paise}`).join("|")}
              productId={product.id}
              initial={vs.map((v) => ({
                id: v.id,
                thickness: v.thickness ?? "",
                size: v.thickness ? (v.dimensions ?? "") : v.label,
                price: paiseToRupeesInput(v.price_paise),
                sale: paiseToRupeesInput(v.sale_price_paise),
              }))}
            />
          </details>
        )}
        {(variants?.length ?? 0) > 1 && (
          <div className={`${card} mt-6 border-accent/50`}>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-deep">Same price for all {variants!.length} options</h3>
            <p className="mb-4 mt-2 text-[13px] text-muted">Sets one price on every option below in one go. You can still change any single option afterwards.</p>
            <ApplyPriceForm scope="product" id={product.id} name={product.name} />
          </div>
        )}
        {(variants?.length ?? 0) > 0 && (
          <div className={`${card} mt-6`}>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-deep">Discount on this product</h3>
            <p className="mb-4 mt-2 text-[13px] text-muted">
              Gives a % or ₹ discount on all {variants!.length} option{variants!.length === 1 ? "" : "s"} below. The website shows the old price crossed out next to the new one.
            </p>
            <DiscountForm scope="product" id={product.id} name={product.name} />
          </div>
        )}
        <div className="mt-6 space-y-5">
          {(variants as VariantRow[] | null)?.map((v) => (
            <div key={v.id} className={card}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  {v.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.image_url} alt="" className="h-16 w-16 border border-line object-cover" />
                  )}
                  <div>
                    <p className="text-[14px] text-ink">{v.label} <span className="text-muted">· {v.sku}</span></p>
                    <div className="mt-2">
                      <ImageUploader target={{ kind: "variant", id: v.id }} multiple={false} label={v.image_url ? "Change option photo" : "Add option photo"} />
                    </div>
                  </div>
                </div>
                <ActionButton action={deleteVariant} fields={{ id: v.id }} label="Delete option" confirmText={`Delete option “${v.label}”?`} variant="danger" />
              </div>
              <VariantForm productId={product.id} variant={v} />
            </div>
          ))}
          <div className={`${card} border-dashed border-accent/50`}>
            <h3 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-deep">Add an option</h3>
            <VariantForm productId={product.id} nextSort={variants?.length ?? 0} />
          </div>
        </div>
      </section>


      <section className={`${card} mt-10`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Delete product</h2>
        <p className="mt-2 text-[13px] text-muted">Removes the product, its options and photos. Past orders keep their own copy of the details. To hide it instead, untick “Show on website”.</p>
        <div className="mt-4">
          <ActionButton action={deleteProduct} fields={{ id: product.id }} label="Delete product" confirmText={`Delete “${product.name}” permanently?`} variant="danger" />
        </div>
      </section>
    </>
  );
}
