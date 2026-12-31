import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { loadPricing } from "@/lib/estimate-server";
import { resetEstimateConfig, saveEstimateConfig } from "@/actions/estimate";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminHeader, card, inputClass, labelClass } from "@/components/admin/ui";
import type { ItemType, Material } from "@/lib/estimate";
import { layoutReaderOn, DAILY_LAYOUT_LIMIT } from "@/lib/layout-reader";

export const metadata = { title: "Estimate rates" };

const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;
const cell = `${inputClass} h-10 px-2 text-[13px]`;
const GROUPS: { value: Material["group"]; label: string }[] = [
  { value: "board", label: "Plywood / board" },
  { value: "finish", label: "Finish (outside)" },
  { value: "liner", label: "Liner (inside)" },
  { value: "door", label: "Ready-made door" },
];

/** Product sizes from the catalogue that can be linked to a material, so its live site price is used. */
async function linkableSizes() {
  const { data } = await adminDb()
    .from("products")
    .select("name, category:categories!inner(name), variants(id, label, price_paise, sale_price_paise, is_active)")
    .eq("is_active", true)
    .or("name.ilike.*ply*,name.ilike.*laminate*,name.ilike.*liner*,name.ilike.*ASA*,name.ilike.*acrylic*,name.ilike.*flush*,name.ilike.*board*,name.ilike.*panel*")
    .limit(300);
  const out: { id: string; label: string }[] = [];
  for (const p of data ?? []) {
    if (/hardware/i.test((p.category as unknown as { name: string } | null)?.name ?? "")) continue;
    for (const v of p.variants ?? []) {
      const paise = v.sale_price_paise || v.price_paise;
      if (v.is_active && paise) out.push({ id: v.id, label: `${p.name} · ${v.label} · ₹${paise / 100}` });
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label)).slice(0, 400);
}

export default async function EstimateRates() {
  await requireAdmin();
  const [{ cfg, mats }, sizes] = await Promise.all([loadPricing(), linkableSizes()]);
  const blankMaterial: Material = { key: "", name: "", group: "board", sheetSqft: 32, marketPrice: 0, variantId: null };
  const blankItem: ItemType = { key: "", name: "", dims: "wh", hint: "", defaultBoard: "", defaultFinish: "", boardFactor: 0, finishFactor: 0, linerFactor: 0, doorFactor: 0, consumables: 0, hardware: 0, hardwareFixed: 0, carpenter: 0, carpenterFixed: 0, active: true };
  const materials = [...cfg.materials, blankMaterial];
  const items = [...cfg.items, blankItem];
  const byGroup = (g: Material["group"]) => cfg.materials.filter((m) => m.group === g);

  return (
    <>
      <AdminHeader title="Rates & margin" back={{ href: "/admin/estimates", label: "Estimates" }} />
      <div className="mb-8 max-w-3xl space-y-2 text-[14px] text-muted">
        <p>
          The calculator works out every item as: <b>material + hardware + carpenter = cost</b>, then adds your <b>margin %</b>. Customers only see the final
          price, never this breakup.
        </p>
        <p>
          Materials linked to a PlyMall product use its live website price. The others use the market price you type here. All starting numbers are standard
          assumptions: please check and change them to your real rates.
        </p>
        <p>
          Layout reading from uploaded plans:{" "}
          {layoutReaderOn() ? <b className="text-emerald-700">on (up to {DAILY_LAYOUT_LIMIT} a day)</b> : <b>off (needs an Anthropic API key in Netlify as ANTHROPIC_API_KEY)</b>}
          .
        </p>
      </div>

      <AdminForm action={saveEstimateConfig} submitLabel="Save rates">
        <section className={`${card} mb-8`}>
          <label className="block max-w-[220px]">
            <span className={labelClass}>Margin on cost (%)</span>
            <input name="marginPct" type="number" min={0} max={200} step="0.5" defaultValue={cfg.marginPct} className={inputClass} />
          </label>
        </section>

        <section className={`${card} mb-8 overflow-x-auto`}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Materials</h2>
          <p className="mt-1 text-[13px] text-muted">Price is per sheet (or per sq ft for doors, with sheet size 1). The last row adds a new material.</p>
          <table className="mt-4 w-full min-w-[980px] text-[13px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-muted">
                <th className="p-1">Name</th>
                <th className="p-1">Type</th>
                <th className="p-1">Sheet sq ft</th>
                <th className="p-1">Market price ₹</th>
                <th className="p-1">Use live price of PlyMall product</th>
                <th className="p-1">Now ₹/sq ft</th>
                <th className="p-1">Delete</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m, i) => {
                const p = m.key ? mats.get(m.key) : undefined;
                return (
                  <tr key={m.key || "new"} className="border-t border-line">
                    <td className="p-1">
                      <input type="hidden" name={`m${i}.key`} value={m.key} />
                      <input name={`m${i}.name`} defaultValue={m.name} placeholder={m.key ? "" : "New material…"} className={`${cell} min-w-[220px]`} />
                    </td>
                    <td className="p-1">
                      <select name={`m${i}.group`} defaultValue={m.group} className={cell}>
                        {GROUPS.map((g) => (
                          <option key={g.value} value={g.value}>{g.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1"><input name={`m${i}.sqft`} type="number" step="0.01" min={0} defaultValue={m.sheetSqft} className={`${cell} w-20`} /></td>
                    <td className="p-1"><input name={`m${i}.price`} type="number" step="1" min={0} defaultValue={m.marketPrice} className={`${cell} w-24`} /></td>
                    <td className="p-1">
                      <select name={`m${i}.variant`} defaultValue={m.variantId ?? ""} className={`${cell} max-w-[300px]`}>
                        <option value="">No, use market price</option>
                        {sizes.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1 whitespace-nowrap">
                      {p ? (
                        <>
                          {inr(p.perSqft)}
                          <span className="block text-[11px] text-muted">{p.source === "site" ? "site price" : m.variantId ? "site price missing, market used" : "market price"}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-1 text-center">{m.key && <input type="checkbox" name={`m${i}.delete`} aria-label={`Delete ${m.name}`} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className={`${card} mb-8 overflow-x-auto`}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Items</h2>
          <p className="mt-1 text-[13px] text-muted">
            &ldquo;Per unit&rdquo; means per sq ft of the item (or per running ft for kitchens). Board / finish / liner are the sq ft of sheet used for each unit.
            &ldquo;Per piece&rdquo; amounts are added once for every piece (for example the lock and hinges of a door). The last row adds a new item.
          </p>
          <div className="mt-4 space-y-4">
            {items.map((t, i) => (
              <fieldset key={t.key || "new"} className="border border-line p-4">
                <input type="hidden" name={`i${i}.key`} value={t.key} />
                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="block sm:col-span-1">
                    <span className={labelClass}>Item</span>
                    <input name={`i${i}.name`} defaultValue={t.name} placeholder={t.key ? "" : "New item…"} className={cell} />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Measured as</span>
                    <select name={`i${i}.dims`} defaultValue={t.dims} className={cell}>
                      <option value="wh">Width × height (sq ft)</option>
                      <option value="wl">Width × length (sq ft)</option>
                      <option value="len">Running feet</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className={labelClass}>Hint for customers</span>
                    <input name={`i${i}.hint`} defaultValue={t.hint} className={cell} />
                  </label>
                  <Pick label="Default board" name={`i${i}.board`} value={t.defaultBoard} options={byGroup("board")} />
                  <Pick label="Default finish" name={`i${i}.finish`} value={t.defaultFinish} options={byGroup("finish")} />
                  <Pick label="Door material" name={`i${i}.door`} value={t.doorKey ?? ""} options={byGroup("door")} />
                  <label className="flex items-end gap-2 pb-2 text-[13px]">
                    <input type="checkbox" name={`i${i}.active`} defaultChecked={t.active} /> Show in calculator
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5 lg:grid-cols-10">
                  <Num label="Board / unit" name={`i${i}.boardFactor`} value={t.boardFactor} step="0.05" />
                  <Num label="Finish / unit" name={`i${i}.finishFactor`} value={t.finishFactor} step="0.05" />
                  <Num label="Liner / unit" name={`i${i}.linerFactor`} value={t.linerFactor} step="0.05" />
                  <Num label="Door / unit" name={`i${i}.doorFactor`} value={t.doorFactor} step="0.05" />
                  <Num label="Consumables ₹/unit" name={`i${i}.consumables`} value={t.consumables} />
                  <Num label="Hardware ₹/unit" name={`i${i}.hardware`} value={t.hardware} />
                  <Num label="Hardware ₹/piece" name={`i${i}.hardwareFixed`} value={t.hardwareFixed} />
                  <Num label="Carpenter ₹/unit" name={`i${i}.carpenter`} value={t.carpenter} />
                  <Num label="Carpenter ₹/piece" name={`i${i}.carpenterFixed`} value={t.carpenterFixed} />
                  {t.key ? (
                    <label className="flex items-end gap-2 pb-2 text-[13px] text-red-700">
                      <input type="checkbox" name={`i${i}.delete`} /> Delete
                    </label>
                  ) : (
                    <span />
                  )}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      </AdminForm>

      <div className="mt-10 border-t border-line pt-6">
        <AdminForm action={resetEstimateConfig} submitLabel="Restore starting rates" confirmText="Replace all your rates with the starting rates?">
          <p className="text-[13px] text-muted">Undo all your changes and go back to the starting rates.</p>
        </AdminForm>
      </div>
    </>
  );
}

function Pick({ label, name, value, options }: { label: string; name: string; value: string; options: Material[] }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <select name={name} defaultValue={value} className={cell}>
        <option value="">None</option>
        {options.map((m) => (
          <option key={m.key} value={m.key}>{m.name}</option>
        ))}
      </select>
    </label>
  );
}

function Num({ label, name, value, step = "1" }: { label: string; name: string; value: number; step?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</span>
      <input name={name} type="number" min={0} step={step} defaultValue={value} className={cell} />
    </label>
  );
}
