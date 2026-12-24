import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { formatINR } from "@/lib/money";
import { AdminHeader, card } from "@/components/admin/ui";
import { AutoFilterForm } from "@/components/admin/AutoFilterForm";
import { ReportDownload, type ReportTable } from "@/components/admin/ReportDownload";

export const metadata = { title: "Sales reports" };

/** Orders that count as a sale: paid and not cancelled. */
const SOLD = ["paid", "processing", "shipped", "delivered"];
const IST = 5.5 * 60 * 60 * 1000;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
/** "2026-12-15" in India time. */
const istDay = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Line = {
  quantity: number;
  line_total_paise: number;
  product_name: string;
  variant_label: string;
  sku: string;
  category_name: string | null;
  subcategory_name: string | null;
  brand_name: string | null;
  variant: { product: { name: string; category: { name: string } | null; brand: { name: string } | null } | null } | null;
  order: { id: string; status: string; created_at: string; paid_at: string | null };
};

type Group = { key: string; label: string; orders: Set<string>; units: number; sales: number };

function groupBy(lines: Line[], keyOf: (l: Line) => [string, string]) {
  const map = new Map<string, Group>();
  for (const l of lines) {
    const [key, label] = keyOf(l);
    const g = map.get(key) ?? { key, label, orders: new Set(), units: 0, sales: 0 };
    g.orders.add(l.order.id);
    g.units += l.quantity;
    g.sales += l.line_total_paise;
    map.set(key, g);
  }
  return [...map.values()];
}

const presets = () => {
  const today = istDay(new Date());
  const [y, m] = today.split("-").map(Number);
  const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-01`;
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
  const lastOfPrev = istDay(new Date(Date.UTC(y, m - 1, 0)));
  const threeBack = m <= 2 ? [y - 1, m + 10] : [y, m - 2];
  const fy = m >= 4 ? y : y - 1;
  return [
    { label: "Today", from: today, to: today },
    { label: "This month", from: first(y, m), to: today },
    { label: "Last month", from: first(prev[0], prev[1]), to: lastOfPrev },
    { label: "Last 3 months", from: first(threeBack[0], threeBack[1]), to: today },
    { label: "This financial year", from: `${fy}-04-01`, to: today },
    { label: "All time", from: "", to: "" },
  ];
};

export default async function Reports({ searchParams }: PageProps<"/admin/reports">) {
  await requireAdmin();
  const sp = await searchParams;
  const from = isDate(str(sp.from)) ? str(sp.from) : "";
  const to = isDate(str(sp.to)) ? str(sp.to) : "";
  const db = adminDb();

  // Every sold order line (paged: Supabase returns at most 1000 rows per request).
  const lines: Line[] = [];
  for (let at = 0; ; at += 1000) {
    let q = db
      .from("order_items")
      .select(
        "quantity, line_total_paise, product_name, variant_label, sku, category_name, subcategory_name, brand_name, variant:variants(product:products(name, category:categories(name), brand:brands(name))), order:orders!inner(id, status, created_at, paid_at)",
      )
      .in("order.status", SOLD)
      .order("id")
      .range(at, at + 999);
    if (from) q = q.gte("order.created_at", new Date(Date.parse(`${from}T00:00:00Z`) - IST).toISOString());
    if (to) q = q.lt("order.created_at", new Date(Date.parse(`${to}T00:00:00Z`) - IST + 864e5).toISOString());
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    lines.push(...((data ?? []) as unknown as Line[]));
    if (!data || data.length < 1000) break;
  }

  // Units sold till date, per option (all time, whatever the dates above).
  const allTime = new Map<string, number>();
  for (let at = 0; ; at += 1000) {
    const { data } = await db.from("order_items").select("sku, quantity, order:orders!inner(status)").in("order.status", SOLD).order("id").range(at, at + 999);
    for (const r of data ?? []) allTime.set(r.sku, (allTime.get(r.sku) ?? 0) + r.quantity);
    if (!data || data.length < 1000) break;
  }

  const when = (l: Line) => istDay(new Date(l.order.paid_at ?? l.order.created_at));
  const category = (l: Line) => l.category_name ?? l.variant?.product?.category?.name ?? "Not known (product deleted)";
  const brand = (l: Line) => l.brand_name ?? l.variant?.product?.brand?.name ?? "No brand";

  const orders = new Set(lines.map((l) => l.order.id));
  const units = lines.reduce((n, l) => n + l.quantity, 0);
  const sales = lines.reduce((n, l) => n + l.line_total_paise, 0);

  const byMonth = groupBy(lines, (l) => [when(l).slice(0, 7), monthName(when(l).slice(0, 7))]).sort((a, b) => b.key.localeCompare(a.key));
  const byDay = groupBy(lines, (l) => [when(l), dayName(when(l))]).sort((a, b) => b.key.localeCompare(a.key));
  const bySales = (a: Group, b: Group) => b.sales - a.sales || b.units - a.units;
  const byCategory = groupBy(lines, (l) => [category(l), category(l)]).sort(bySales);
  const bySub = groupBy(lines, (l) => [`${category(l)} › ${l.subcategory_name ?? "—"}`, `${category(l)} › ${l.subcategory_name ?? "No subcategory"}`]).sort(bySales);
  const byBrand = groupBy(lines, (l) => [brand(l), brand(l)]).sort(bySales);
  const byItem = groupBy(lines, (l) => [l.sku, `${l.product_name} — ${l.variant_label}`]).sort(bySales);

  const table = (title: string, first: string, groups: Group[], extra?: (g: Group) => number): ReportTable => ({
    title,
    head: [first, "Orders", "Units", "Sales (₹)", ...(extra ? ["Units sold till date"] : [])],
    rows: groups.map((g) => [g.label, g.orders.size, g.units, g.sales / 100, ...(extra ? [extra(g)] : [])]),
  });
  const tables = [
    table("Month-wise", "Month", byMonth),
    table("Date-wise", "Date", byDay),
    table("Category-wise", "Category", byCategory),
    table("Subcategory-wise", "Subcategory", bySub),
    table("Brand-wise", "Brand", byBrand),
    table("Item-wise", "Item (product — option)", byItem, (g) => allTime.get(g.key) ?? 0),
  ];

  const range = from || to ? `${from ? dayName(from) : "start"} to ${to ? dayName(to) : "today"}` : "All time";
  const link = (f: string, t: string) => {
    const u = new URLSearchParams();
    if (f) u.set("from", f);
    if (t) u.set("to", t);
    return `/admin/reports${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <AdminHeader title="Sales reports">
        <ReportDownload tables={tables} name={`spacecraft-sales-${from || "start"}-to-${to || "today"}.xlsx`} />
      </AdminHeader>

      <div className="mb-4 flex flex-wrap gap-2">
        {presets().map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Link key={p.label} href={link(p.from, p.to)} className={`border px-3 py-1.5 text-[12px] ${active ? "border-accent-deep bg-accent-deep text-ivory" : "border-line text-ink hover:border-ink/40"}`}>
              {p.label}
            </Link>
          );
        })}
      </div>
      <AutoFilterForm className="mb-6 flex flex-wrap items-end gap-3">
        <label className="text-[12px] text-muted">
          From
          <input type="date" name="from" defaultValue={from} className="mt-1 block h-10 border border-line bg-white px-3 text-[14px] text-ink outline-none focus:border-accent-deep" />
        </label>
        <label className="text-[12px] text-muted">
          To
          <input type="date" name="to" defaultValue={to} className="mt-1 block h-10 border border-line bg-white px-3 text-[14px] text-ink outline-none focus:border-accent-deep" />
        </label>
        <button className="h-10 border border-line px-4 text-[12px] hover:border-ink/40">Show</button>
      </AutoFilterForm>

      <p className="mb-4 text-[13px] text-muted">
        {range}. Counts website orders that are paid, being prepared, out for delivery or delivered (not cancelled or unpaid). Sales = item amounts, without delivery charge. Shop counter sales are not included.
      </p>

      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        {[
          ["Sales", formatINR(sales)],
          ["Orders", String(orders.size)],
          ["Units sold", String(units)],
          ["Average order", orders.size ? formatINR(Math.round(sales / orders.size)) : "—"],
        ].map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{label}</p>
            <p className="display mt-2 text-[2rem]">{value}</p>
          </div>
        ))}
      </div>

      {!lines.length ? (
        <p className={`${card} text-muted`}>No sales in this period.</p>
      ) : (
        <div className="grid gap-8">
          {tables.map((t) => (
            <section key={t.title} className={card}>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{t.title} sale</h2>
              <div className="mt-3 max-h-[420px] overflow-auto">
                <table className="w-full min-w-[420px] text-left text-[13px]">
                  <thead className="sticky top-0 bg-white text-[11px] uppercase tracking-[0.12em] text-muted">
                    <tr>{t.head.map((h, i) => <th key={h} className={`py-2 ${i ? "pl-3 text-right" : ""}`}>{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {t.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j} className={`py-2 ${j ? "pl-3 text-right tabular-nums" : ""}`}>{j === 3 ? formatINR(Math.round(Number(c) * 100)) : c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
