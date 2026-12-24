"use client";

import { useState } from "react";
import { applyDiscount } from "@/actions/admin";
import { AdminForm } from "./AdminForm";
import { Field, inputClass, labelClass } from "./ui";

type Scope = "product" | "category" | "all";

/**
 * Discount box: "X % off" or "₹X off" on every priced option of one product,
 * a category, or the whole shop. With `categories`, the admin picks the scope.
 */
export function DiscountForm({
  scope: fixedScope,
  id: fixedId = "",
  name = "",
  categories,
}: {
  scope: Scope;
  id?: string;
  name?: string;
  categories?: { id: string; name: string }[];
}) {
  const [kind, setKind] = useState<"percent" | "flat">("percent");
  const [pick, setPick] = useState("all");
  const scope: Scope = categories ? (pick === "all" ? "all" : "category") : fixedScope;
  const id = categories ? (pick === "all" ? "" : pick) : fixedId;
  const pickedName = categories?.find((c) => c.id === pick)?.name ?? name;
  const target =
    scope === "all" ? "every product in the shop" : scope === "category" ? `every product in “${pickedName}”` : `every option of “${pickedName}”`;
  const p = `disc-${scope}-${fixedId}-`;

  return (
    <div className="space-y-6">
      <AdminForm action={applyDiscount} submitLabel="Apply discount" confirmText={`Apply this discount to ${target}? Their current sale prices will be replaced.`}>
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value={kind} />
        {categories && (
          <div className="mb-4">
            <label htmlFor={`${p}pick`} className={labelClass}>Apply to</label>
            <select id={`${p}pick`} value={pick} onChange={(e) => setPick(e.target.value)} className={`${inputClass} h-11`}>
              <option value="all">All products (whole shop)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>Category: {c.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className={labelClass}>Discount type</span>
            <div className="mt-2 flex gap-2">
              {(["percent", "flat"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  aria-pressed={kind === k}
                  className={`h-11 flex-1 border text-[13px] transition-colors ${kind === k ? "border-accent bg-accent text-ivory" : "border-line text-ink hover:border-ink/40"}`}
                >
                  {k === "percent" ? "% off" : "₹ off"}
                </button>
              ))}
            </div>
          </div>
          <Field
            idPrefix={p}
            label={kind === "percent" ? "Discount (%)" : "Discount (₹ per item)"}
            name="value"
            inputMode="decimal"
            required
            placeholder={kind === "percent" ? "10" : "50"}
            hint="Worked out from each option's normal price. Options without a price are skipped."
          />
        </div>
      </AdminForm>
      <AdminForm action={applyDiscount} submitLabel="Remove discount" confirmText={`Remove the discount from ${target}? Normal prices will show again.`}>
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="mode" value="remove" />
        <p className="text-[13px] text-muted">Ends the sale: clears the sale price on {target}.</p>
      </AdminForm>
    </div>
  );
}
