import { requireAdmin } from "@/lib/admin-auth";
import { AdminHeader, card } from "@/components/admin/ui";
import { ImportSheet, TemplateButton } from "@/components/admin/SheetTools";

export const metadata = { title: "Upload products from Excel" };

export default async function ImportProducts() {
  await requireAdmin();
  return (
    <>
      <AdminHeader title="Upload from Excel" back={{ href: "/admin/products", label: "Products" }} />
      <section className={`${card} mb-6 text-[14px] leading-relaxed`}>
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">How it works</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5">
          <li>Download the blank sheet. It also has a “How to fill” tab and a “Lists” tab with every category, subcategory and brand name.</li>
          <li>Fill one row per option (size / thickness / finish). Rows with the same product name and category become one product.</li>
          <li>Upload it here. The sheet is checked first and you see what will change. Nothing is saved until you press Save.</li>
          <li>New products stay hidden unless “Show on website” is Yes, so you can add photos first.</li>
        </ol>
        <p className="mt-3 text-muted">
          To change rates of existing products: on the Products page, filter, press “Download as Excel”, change the rates, and upload that file here. Rows keep their SKU, so the same options are updated.
        </p>
        <div className="mt-4"><TemplateButton /></div>
      </section>
      <ImportSheet />
    </>
  );
}
