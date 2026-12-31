import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listEstimates } from "@/lib/estimate-server";
import { AdminHeader, Pill, card } from "@/components/admin/ui";

export const metadata = { title: "Estimates" };

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function AdminEstimates() {
  await requireAdmin();
  const list = await listEstimates();
  return (
    <>
      <AdminHeader title="Estimates">
        <Link href="/admin/estimates/new" className="inline-flex h-11 items-center bg-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white">New estimate</Link>
        <Link href="/admin/estimates/rates" className="inline-flex h-11 items-center border border-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em]">Rates & margin</Link>
      </AdminHeader>
      <p className="mb-6 max-w-2xl text-[14px] text-muted">
        Estimates made by customers on the website calculator (plymall.in/estimate) and by you. Customers who filled in their details but did not finish show
        as &ldquo;Details only&rdquo;: call them, they are warm leads.
      </p>
      {list.length === 0 ? (
        <p className={`${card} text-[14px] text-muted`}>No estimates yet.</p>
      ) : (
        <div className={`${card} overflow-x-auto p-0`}>
          <table className="w-full min-w-[720px] text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-muted">
                <th className="p-3">Estimate</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Items</th>
                <th className="p-3 text-right">Price</th>
                <th className="p-3 text-right">Margin</th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.ref} className="border-b border-line align-top hover:bg-beige/40">
                  <td className="p-3">
                    <Link href={`/admin/estimates/${e.ref}`} className="font-semibold underline">{e.ref}</Link>
                    <span className="block text-muted">{when(e.createdAt)}</span>
                    {e.source === "admin" && <Pill>Made in admin</Pill>}
                  </td>
                  <td className="p-3">
                    {e.customer.name}
                    <a href={`tel:+91${e.customer.phone}`} className="block text-muted underline">{e.customer.phone}</a>
                    <span className="block text-muted">{e.customer.locality}</span>
                  </td>
                  <td className="p-3">
                    {e.lines.length ? e.lines.map((l) => l.itemName).join(", ") : <Pill tone="warn">Details only</Pill>}
                    {e.layoutPath && <span className="block text-muted">Layout attached</span>}
                  </td>
                  <td className="p-3 text-right font-semibold">{e.lines.length ? inr(e.totals.price) : "—"}</td>
                  <td className="p-3 text-right text-muted">{e.lines.length ? inr(e.totals.margin) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
