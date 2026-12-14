import { applyPriceToAll } from "@/actions/admin";
import { AdminForm } from "./AdminForm";
import { Field } from "./ui";

/** "Apply one price to all options" box for a product or a whole category. */
export function ApplyPriceForm({ scope, id, name }: { scope: "product" | "category"; id: string; name: string }) {
  const target = scope === "product" ? `every option of “${name}”` : `every option of every product in “${name}”`;
  return (
    <AdminForm
      action={applyPriceToAll}
      submitLabel="Apply to all"
      confirmText={`Set this price on ${target}? Their current prices will be replaced.`}
    >
      <input type="hidden" name="scope" value={scope} />
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field idPrefix={`all-${scope}-`} label="Price (₹)" name="price" inputMode="decimal" required placeholder="250" />
        <Field idPrefix={`all-${scope}-`} label="Sale price (₹)" name="sale_price" inputMode="decimal" hint="Optional. Leave empty to remove sale prices." />
      </div>
    </AdminForm>
  );
}
