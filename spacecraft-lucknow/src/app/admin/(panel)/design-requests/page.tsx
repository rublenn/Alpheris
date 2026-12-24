import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { updateDesignRequest } from "@/actions/admin";
import { AdminHeader, inputClass } from "@/components/admin/ui";
import { dateTime } from "@/components/shop/OrderDetails";

export const metadata = { title: "3D design requests" };

const STATUSES = [
  { value: "new", label: "New: call them" },
  { value: "contacted", label: "Contacted" },
  { value: "design_sent", label: "Design sent" },
  { value: "closed", label: "Closed" },
];

export default async function DesignRequests({ searchParams }: PageProps<"/admin/design-requests">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && STATUSES.some((s) => s.value === sp.status) ? sp.status : "";
  const db = adminDb();

  let query = db.from("design_requests").select("*").order("created_at", { ascending: false }).limit(200);
  if (status) query = query.eq("status", status);
  const { data: rows } = await query;

  // Floor plans are private: make links that work for 1 hour.
  const paths = (rows ?? []).map((r) => r.floor_plan_path).filter(Boolean) as string[];
  const signed = paths.length ? (await db.storage.from("floor-plans").createSignedUrls(paths, 3600)).data ?? [] : [];
  const planUrl = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return (
    <>
      <AdminHeader title="Free 3D design requests" />
      <p className="-mt-4 mb-6 max-w-2xl text-[14px] text-muted">
        People who asked for a free 3D interior design from the homepage. Call them, then change the status so the team
        knows it is handled. Floor plan links work for 1 hour (reload the page for a new link).
      </p>
      <nav className="mb-6 flex flex-wrap gap-2">
        {[{ value: "", label: "All" }, ...STATUSES].map((t) => (
          <Link
            key={t.value}
            href={t.value ? `/admin/design-requests?status=${t.value}` : "/admin/design-requests"}
            className={`border px-3 py-1.5 text-[12px] ${status === t.value ? "border-accent text-ink" : "border-line text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {rows?.length ? (
        <ul className="grid gap-4">
          {rows.map((r) => {
            const url = r.floor_plan_path ? planUrl.get(r.floor_plan_path) : null;
            return (
              <li key={r.id} className="border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[17px] font-semibold text-ink">{r.name}</p>
                    <p className="mt-1 text-[14px]">
                      <a href={`tel:+91${r.phone}`} className="text-accent-deep underline underline-offset-4">+91 {r.phone}</a>
                      {" · "}
                      <a href={`https://wa.me/91${r.phone}`} target="_blank" rel="noopener noreferrer" className="text-accent-deep underline underline-offset-4">WhatsApp</a>
                    </p>
                    {(r.address_line || r.pincode) && (
                      <p className="mt-2 max-w-2xl text-[14px] text-ink">
                        {[r.address_line, r.locality, r.city && r.state ? `${r.city}, ${r.state}` : r.city, r.pincode].filter(Boolean).join(", ")}
                        {r.pincode && (
                          <span className={`ml-2 text-[12px] ${r.pin_verified ? "text-emerald-800" : "text-amber-800"}`}>
                            {r.pin_verified ? "✓ PIN checked" : "PIN not checked"}
                          </span>
                        )}
                        {" · "}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([r.address_line, r.locality, r.city, r.pincode].filter(Boolean).join(", "))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent-deep underline underline-offset-4"
                        >
                          Map ↗
                        </a>
                      </p>
                    )}
                    <p className="mt-2 text-[14px] text-muted">
                      {r.carpet_area_sqft ? `${r.carpet_area_sqft} sq ft` : "Area not given"}
                      {r.property_type ? ` · ${r.property_type}` : ""}
                      {" · "}
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-accent-deep underline underline-offset-4">
                          Open floor plan{r.floor_plan_name ? ` (${r.floor_plan_name})` : ""} ↗
                        </a>
                      ) : r.floor_plan_path ? (
                        "Floor plan uploaded (link unavailable)"
                      ) : (
                        "No floor plan"
                      )}
                    </p>
                    {r.notes && <p className="mt-2 max-w-2xl whitespace-pre-line text-[14px] text-ink">“{r.notes}”</p>}
                  </div>
                  <p className="text-[12px] text-muted">{dateTime(r.created_at)}</p>
                </div>
                <form action={updateDesignRequest} className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
                  <input type="hidden" name="id" value={r.id} />
                  <label className="text-[12px] text-muted">
                    Status
                    <select name="status" defaultValue={r.status} className={`${inputClass} mt-1 h-10 w-48`}>
                      {STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-[240px] flex-1 text-[12px] text-muted">
                    Team notes
                    <input name="admin_notes" defaultValue={r.admin_notes} placeholder="e.g. Called on Monday, site visit Friday" className={`${inputClass} mt-1 h-10`} />
                  </label>
                  <button className="h-10 bg-ink px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white">Save</button>
                </form>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border border-line p-6 text-[14px] text-muted">No requests here yet.</p>
      )}
    </>
  );
}
