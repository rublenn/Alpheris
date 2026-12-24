"use client";

import { useState } from "react";
import { saveSizePriceTable } from "@/actions/admin";
import { AdminForm } from "./AdminForm";
import { inputClass } from "./ui";

export type SizeTableRow = { id?: string; thickness: string; size: string; price: string; sale: string };
type Group = { key: number; thickness: string; rows: (SizeTableRow & { key: number })[] };

let nextKey = 1;
const k = () => nextKey++;

/**
 * Plywood-style price table: one block per thickness (18 mm, 12 mm…), each with
 * its own sizes and rates. Saving replaces this product's options with the table.
 */
export function SizePriceTable({ productId, initial }: { productId: string; initial: SizeTableRow[] }) {
  const [groups, setGroups] = useState<Group[]>(() => {
    const out: Group[] = [];
    for (const r of initial) {
      let g = out.find((x) => x.thickness === r.thickness);
      if (!g) out.push((g = { key: k(), thickness: r.thickness, rows: [] }));
      g.rows.push({ ...r, key: k() });
    }
    return out.length ? out : [{ key: k(), thickness: "", rows: [{ key: k(), thickness: "", size: "", price: "", sale: "" }] }];
  });

  const update = (gk: number, fn: (g: Group) => Group) => setGroups((gs) => gs.map((g) => (g.key === gk ? fn(g) : g)));
  const setRow = (gk: number, rk: number, patch: Partial<SizeTableRow>) =>
    update(gk, (g) => ({ ...g, rows: g.rows.map((r) => (r.key === rk ? { ...r, ...patch } : r)) }));

  const rows = groups.flatMap((g) => g.rows.map(({ id, size, price, sale }) => ({ id, thickness: g.thickness, size, price, sale })));
  const count = rows.length;
  const small = `${inputClass} h-10`;

  return (
    <AdminForm action={saveSizePriceTable} submitLabel="Save price table" confirmText={`Save this table? The product will have exactly these ${count} options; options not in the table are removed.`}>
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <div className="space-y-5">
        {groups.map((g, gi) => (
          <div key={g.key} className="border border-line p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Thickness</span>
                <input
                  value={g.thickness}
                  onChange={(e) => update(g.key, (x) => ({ ...x, thickness: e.target.value }))}
                  placeholder="18 mm"
                  aria-label={`Thickness ${gi + 1}`}
                  className={`${small} w-36`}
                />
              </label>
              <span className="pb-2 text-[13px] text-muted">{g.rows.length} size{g.rows.length === 1 ? "" : "s"}</span>
              <button
                type="button"
                onClick={() => setGroups((gs) => [...gs.slice(0, gi + 1), { key: k(), thickness: "", rows: g.rows.map((r) => ({ ...r, id: undefined, key: k(), price: "", sale: "" })) }, ...gs.slice(gi + 1)])}
                className="ml-auto h-9 border border-line px-3 text-[12px] text-ink hover:border-ink/40"
              >
                Copy sizes to new thickness
              </button>
              <button
                type="button"
                onClick={() => setGroups((gs) => gs.filter((x) => x.key !== g.key))}
                className="h-9 border border-red-600/40 px-3 text-[12px] text-red-700 hover:bg-red-500/10"
              >
                Remove thickness
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-[13px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-[0.14em] text-muted">
                    <th className="pb-2 font-semibold">Size</th>
                    <th className="pb-2 font-semibold">Price (₹)</th>
                    <th className="pb-2 font-semibold">Sale price (₹)</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r, ri) => (
                    <tr key={r.key}>
                      <td className="py-1 pr-2">
                        <input value={r.size} onChange={(e) => setRow(g.key, r.key, { size: e.target.value })} placeholder="8 ft × 4 ft" aria-label={`Size, row ${ri + 1}`} className={small} />
                      </td>
                      <td className="py-1 pr-2">
                        <input value={r.price} onChange={(e) => setRow(g.key, r.key, { price: e.target.value })} inputMode="decimal" placeholder="On request" aria-label={`Price, row ${ri + 1}`} className={small} />
                      </td>
                      <td className="py-1 pr-2">
                        <input value={r.sale} onChange={(e) => setRow(g.key, r.key, { sale: e.target.value })} inputMode="decimal" placeholder="Optional" aria-label={`Sale price, row ${ri + 1}`} className={small} />
                      </td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remove row ${ri + 1}`}
                          onClick={() => update(g.key, (x) => ({ ...x, rows: x.rows.filter((y) => y.key !== r.key) }))}
                          className="h-10 w-10 border border-line text-muted hover:border-red-600/40 hover:text-red-700"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => update(g.key, (x) => ({ ...x, rows: [...x.rows, { key: k(), thickness: x.thickness, size: "", price: "", sale: "" }] }))}
              className="mt-3 h-9 border border-dashed border-accent/60 px-3 text-[12px] text-accent-deep hover:bg-accent/5"
            >
              + Add size
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setGroups((gs) => [...gs, { key: k(), thickness: "", rows: [{ key: k(), thickness: "", size: "", price: "", sale: "" }] }])}
          className="h-10 border border-dashed border-accent/60 px-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-deep hover:bg-accent/5"
        >
          + Add thickness
        </button>
      </div>
      <p className="mt-4 text-[12px] text-muted">Empty price = “price on request”.</p>
    </AdminForm>
  );
}
