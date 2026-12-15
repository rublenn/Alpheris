"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { bulkProducts, type BulkRequest, type ProductFilter } from "@/actions/products-bulk";
import { Pill } from "@/components/admin/ui";

export type TableProduct = {
  id: string;
  name: string;
  options: number;
  category: string;
  subcategory: string;
  brand: string;
  price: string;
  photos: number;
  visible: boolean;
  star: boolean;
  sample: boolean;
};

type Cat = { id: string; name: string; subs: { id: string; name: string }[] };

const btn = "h-9 px-3 text-[12px] font-semibold transition-colors disabled:opacity-50";

/** The admin product list with checkboxes and actions for the selected products. */
export function ProductTable({
  products,
  total,
  filter,
  categories,
  brands,
}: {
  products: TableProduct[];
  total: number;
  filter: ProductFilter;
  categories: Cat[];
  brands: { id: string; name: string }[];
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [tool, setTool] = useState<"" | "move" | "brand" | "price">("");
  const [cat, setCat] = useState("");
  const [sub, setSub] = useState("");
  const [brand, setBrand] = useState("");
  const [price, setPrice] = useState({ mode: "percent" as "percent" | "rupees", direction: "up" as "up" | "down", amount: "" });
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();

  const pageIds = products.map((p) => p.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => picked.has(id));
  const count = allMatching ? total : picked.size;
  const what = `${count} product${count === 1 ? "" : "s"}`;

  const toggle = (id: string) => {
    setAllMatching(false);
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const togglePage = () => {
    setAllMatching(false);
    setPicked(allOnPage ? new Set() : new Set(pageIds));
  };

  const run = (req: BulkRequest, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      setMsg({});
      const res = await bulkProducts(allMatching ? { filter } : { ids: [...picked] }, req);
      setMsg(res);
      if (res.ok) {
        setPicked(new Set());
        setAllMatching(false);
        setTool("");
      }
    });
  };

  const field = "h-9 border border-line bg-white px-3 text-[13px] text-ink outline-none transition-colors focus:border-accent-deep";
  const sel = `${field} min-w-[160px]`;
  const subs = categories.find((c) => c.id === cat)?.subs ?? [];

  return (
    <>
      {(count > 0 || msg.ok || msg.error) && (
        <div className="sticky top-0 z-10 mb-3 border border-accent/50 bg-white p-3 shadow-sm">
          {count > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 text-[13px] font-semibold">{what} selected</span>
              <button disabled={busy} className={`${btn} border border-line hover:border-ink/40`} onClick={() => run({ kind: "show" })}>Show on website</button>
              <button disabled={busy} className={`${btn} border border-line hover:border-ink/40`} onClick={() => run({ kind: "hide" })}>Hide</button>
              <button disabled={busy} className={`${btn} border ${tool === "move" ? "border-accent" : "border-line"} hover:border-ink/40`} onClick={() => setTool(tool === "move" ? "" : "move")}>Change category</button>
              <button disabled={busy} className={`${btn} border ${tool === "brand" ? "border-accent" : "border-line"} hover:border-ink/40`} onClick={() => setTool(tool === "brand" ? "" : "brand")}>Change brand</button>
              <button disabled={busy} className={`${btn} border ${tool === "price" ? "border-accent" : "border-line"} hover:border-ink/40`} onClick={() => setTool(tool === "price" ? "" : "price")}>Change price</button>
              <button
                disabled={busy}
                className={`${btn} border border-red-600/50 text-red-700 hover:bg-red-500/10`}
                onClick={() => run({ kind: "delete" }, `Delete ${what} with all their options and photos? This cannot be undone.`)}
              >
                Delete
              </button>
              <button className="ml-auto text-[12px] text-muted hover:text-ink" onClick={() => { setPicked(new Set()); setAllMatching(false); setTool(""); }}>
                Clear selection
              </button>
            </div>
          )}

          {count > 0 && tool === "move" && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <select className={sel} value={cat} onChange={(e) => { setCat(e.target.value); setSub(""); }} aria-label="New category">
                <option value="">Choose category…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className={sel} value={sub} onChange={(e) => setSub(e.target.value)} disabled={!cat} aria-label="New subcategory">
                <option value="">No subcategory</option>
                {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button disabled={busy || !cat} className={`${btn} bg-accent text-ivory hover:bg-accent-deep`} onClick={() => run({ kind: "move", category: cat, sub }, `Move ${what} to this category?`)}>
                Move
              </button>
            </div>
          )}

          {count > 0 && tool === "brand" && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <select className={sel} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="New brand">
                <option value="">Choose brand…</option>
                <option value="none">No brand</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button disabled={busy || !brand} className={`${btn} bg-accent text-ivory hover:bg-accent-deep`} onClick={() => run({ kind: "brand", brand }, `Change the brand of ${what}?`)}>
                Apply
              </button>
            </div>
          )}

          {count > 0 && tool === "price" && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[13px]">
              <select className={sel} value={price.direction} onChange={(e) => setPrice({ ...price, direction: e.target.value as "up" | "down" })} aria-label="Increase or decrease">
                <option value="up">Increase by</option>
                <option value="down">Decrease by</option>
              </select>
              <input
                className={`${field} w-24`}
                inputMode="decimal"
                placeholder="5"
                value={price.amount}
                onChange={(e) => setPrice({ ...price, amount: e.target.value.replace(/[^\d.]/g, "") })}
                aria-label="Amount"
              />
              <select className={sel} value={price.mode} onChange={(e) => setPrice({ ...price, mode: e.target.value as "percent" | "rupees" })} aria-label="Percent or rupees">
                <option value="percent">% (percent)</option>
                <option value="rupees">₹ (rupees)</option>
              </select>
              <button
                disabled={busy || !Number(price.amount)}
                className={`${btn} bg-accent text-ivory hover:bg-accent-deep`}
                onClick={() =>
                  run(
                    { kind: "price", mode: price.mode, direction: price.direction, amount: Number(price.amount) },
                    `${price.direction === "up" ? "Increase" : "Decrease"} the price of every option of ${what} by ${price.mode === "rupees" ? "₹" : ""}${price.amount}${price.mode === "percent" ? "%" : ""}?`,
                  )
                }
              >
                Apply
              </button>
              <span className="text-muted">Applies to the normal and sale price of every option. Options without a price are skipped.</span>
            </div>
          )}

          {busy && <p className="mt-2 text-[13px] text-muted">Working…</p>}
          {msg.ok && <p role="status" className="mt-2 text-[13px] text-emerald-700">{msg.ok}</p>}
          {msg.error && <p role="alert" className="mt-2 text-[13px] text-red-700">{msg.error}</p>}
        </div>
      )}

      {allOnPage && total > products.length && (
        <p className="mb-3 bg-beige p-3 text-[13px]">
          {allMatching ? (
            <>All <b>{total}</b> products that match the filter are selected. <button className="underline" onClick={() => setAllMatching(false)}>Only this page</button></>
          ) : (
            <>The {products.length} products on this page are selected. <button className="font-semibold underline" onClick={() => setAllMatching(true)}>Select all {total} that match the filter</button></>
          )}
        </p>
      )}

      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[800px] text-left text-[14px]">
          <thead className="bg-beige text-[11px] uppercase tracking-[0.14em] text-muted">
            <tr>
              <th className="w-10 p-3">
                <input type="checkbox" checked={allOnPage} onChange={togglePage} aria-label="Select all on this page" className="h-4 w-4 accent-[var(--color-accent-deep)]" />
              </th>
              <th className="p-3">Product</th><th className="p-3">Category / brand</th><th className="p-3">Price</th>
              <th className="p-3">Photos</th><th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => (
              <tr key={p.id} className={picked.has(p.id) || allMatching ? "bg-accent/5" : "hover:bg-white"}>
                <td className="p-3">
                  <input
                    type="checkbox"
                    checked={allMatching || picked.has(p.id)}
                    onChange={() => toggle(p.id)}
                    aria-label={`Select ${p.name}`}
                    className="h-4 w-4 accent-[var(--color-accent-deep)]"
                  />
                </td>
                <td className="p-3">
                  <Link href={`/admin/products/${p.id}`} className="text-ink hover:text-accent-deep">{p.name}</Link>
                  <span className="block text-[12px] text-muted">{p.options} option{p.options === 1 ? "" : "s"}</span>
                </td>
                <td className="p-3 text-muted">
                  {p.category}
                  {p.subcategory && <span className="text-[12px]"> › {p.subcategory}</span>}
                  <span className="block text-[12px]">{p.brand}</span>
                </td>
                <td className="p-3">{p.price || <span className="text-muted">On request</span>}</td>
                <td className="p-3">{p.photos || <span className="text-muted">0</span>}</td>
                <td className="space-x-1 p-3">
                  {p.visible ? <Pill tone="good">Visible</Pill> : <Pill>Hidden</Pill>}
                  {p.star && <Pill tone="gold">⭐ Star</Pill>}
                  {p.sample && <Pill tone="warn">Sample</Pill>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!products.length && <p className="p-6 text-muted">No products found.</p>}
      </div>
    </>
  );
}
