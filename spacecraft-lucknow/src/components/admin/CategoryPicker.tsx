"use client";

import { useState } from "react";
import { inputClass, labelClass } from "@/components/shop/bits";

export type CategoryOption = { id: string; name: string; subcategories?: { id: string; name: string; sort_order: number }[] | null };

/** Category + (optional) subcategory selects; the subcategory list follows the chosen category. */
export function CategoryPicker({
  categories,
  categoryId,
  subcategoryId,
}: {
  categories: CategoryOption[];
  categoryId?: string;
  subcategoryId?: string | null;
}) {
  const [cat, setCat] = useState(categoryId ?? "");
  const [sub, setSub] = useState(subcategoryId ?? "");
  const subs = [...(categories.find((c) => c.id === cat)?.subcategories ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
  );
  return (
    <>
      <div>
        <label htmlFor="category_id" className={labelClass}>Category</label>
        <select
          id="category_id"
          name="category_id"
          required
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setSub("");
          }}
          className={`${inputClass} h-11`}
        >
          <option value="" disabled>Choose…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="subcategory_id" className={labelClass}>Subcategory</label>
        <select id="subcategory_id" name="subcategory_id" value={sub} onChange={(e) => setSub(e.target.value)} className={`${inputClass} h-11`} disabled={!subs.length}>
          <option value="">{subs.length ? "None" : "No subcategories in this category"}</option>
          {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    </>
  );
}
