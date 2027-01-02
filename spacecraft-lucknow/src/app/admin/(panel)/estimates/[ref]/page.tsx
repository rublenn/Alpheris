import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { layoutUrl, readEstimate } from "@/lib/estimate-server";
import { deleteEstimate, saveEstimateHardware, saveEstimateNote } from "@/actions/estimate";
import { hardwareRows } from "@/lib/estimate";
import { AdminHeader, card, inputClass } from "@/components/admin/ui";
import { EstimateSheet } from "@/components/estimate/EstimateSheet";
import { PrintButton } from "@/components/estimate/PrintButton";
import { site } from "@/lib/site";

export const metadata = { title: "Estimate" };

export default async function AdminEstimate({ params }: PageProps<"/admin/estimates/[ref]">) {
  await requireAdmin();
  const { ref } = await params;
  const e = await readEstimate(ref);
  if (!e) notFound();
  const customerLink = `/estimate/${e.ref}?t=${e.token}`;
  const shareText = `Hello ${e.customer.name.split(" ")[0]}, here is your PlyMall interior estimate ${e.ref}: https://www.plymall.in${customerLink}`;
  return (
    <>
      <div className="print:hidden">
        <AdminHeader title={e.ref} back={{ href: "/admin/estimates", label: "Estimates" }}>
          <PrintButton label="Print breakup" />
          <Link href={customerLink} target="_blank" className="inline-flex h-11 items-center border border-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em]">Customer copy ↗</Link>
          <a href={`https://wa.me/91${e.customer.phone}?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center bg-[#25D366] px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white">Send on WhatsApp</a>
        </AdminHeader>
        <p className="mb-6 text-[13px] text-muted">
          Only you see this breakup. The customer copy shows one price per item. Phone: {site.phoneDisplay} is printed on it for the actual estimate.
        </p>
      </div>
      <EstimateSheet e={e} view="admin" layoutHref={await layoutUrl(e.layoutPath)} />
      {e.lines.length > 0 && (
        <form action={saveEstimateHardware} className={`${card} mt-8 print:hidden`}>
          <input type="hidden" name="ref" value={e.ref} />
          <h2 className="text-[15px] font-semibold">Revise hardware & accessories</h2>
          <p className="mt-1 text-[13px] text-muted">
            Change the count or ₹, add a row, or clear a name to remove it. Material and carpenter stay the same; cost, margin and the customer&rsquo;s price are
            worked out again. The customer copy shows the new total straight away.
          </p>
          {e.lines.map((l, j) => (
            <div key={j} className="mt-5">
              <p className="text-[13px] font-semibold">
                {j + 1}. {l.itemName} · {l.size} × {l.input.qty}
                {l.input.label ? ` · ${l.input.label}` : ""}
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[520px] text-[13px]">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-[0.14em] text-muted">
                      <th className="pb-1 pr-2 font-semibold">Hardware / accessory</th>
                      <th className="w-24 pb-1 pr-2 font-semibold">Count</th>
                      <th className="w-32 pb-1 font-semibold">₹ each</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...hardwareRows(l), { name: "", count: 0, price: 0 }, { name: "", count: 0, price: 0 }].map((h, k) => (
                      <tr key={k}>
                        <td className="pb-1 pr-2"><input name={`l${j}.h${k}.name`} defaultValue={h.name} placeholder={h.name ? "" : "Add hardware…"} className={`${inputClass} h-10 px-2 text-[13px]`} /></td>
                        <td className="pb-1 pr-2"><input name={`l${j}.h${k}.count`} type="number" min="0" step="1" defaultValue={h.count || ""} className={`${inputClass} h-10 px-2 text-[13px]`} /></td>
                        <td className="pb-1"><input name={`l${j}.h${k}.price`} type="number" min="0" step="1" defaultValue={h.price || ""} className={`${inputClass} h-10 px-2 text-[13px]`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <button className="mt-5 inline-flex h-10 items-center bg-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white">Save & update estimate</button>
        </form>
      )}
      <div className="mt-8 grid gap-6 print:hidden lg:grid-cols-2">
        <form action={saveEstimateNote} className={card}>
          <input type="hidden" name="ref" value={e.ref} />
          <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-muted" htmlFor="notes">Team notes (not shown to the customer)</label>
          <textarea id="notes" name="notes" defaultValue={e.notes ?? ""} rows={4} maxLength={2000} className={`${inputClass} mt-2 h-auto py-3`} />
          <button className="mt-3 inline-flex h-10 items-center bg-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white">Save note</button>
        </form>
        <form action={deleteEstimate} className={card}>
          <input type="hidden" name="ref" value={e.ref} />
          <p className="text-[13px] text-muted">Delete this estimate and its layout file. This cannot be undone.</p>
          <button className="mt-3 inline-flex h-10 items-center border border-red-700 px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-red-700">Delete estimate</button>
        </form>
      </div>
    </>
  );
}
