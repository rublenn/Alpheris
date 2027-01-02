import { ESTIMATE_NOTES, hardwareRows } from "@/lib/estimate";
import type { SavedEstimate } from "@/lib/estimate-server";
import { site, whatsappLink } from "@/lib/site";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * The estimate document. "customer" shows one all-in amount per item.
 * "admin" adds the material list and the material / hardware / carpenter / margin breakup.
 */
export function EstimateSheet({ e, view, layoutHref }: { e: SavedEstimate; view: "customer" | "admin"; layoutHref?: string | null }) {
  const admin = view === "admin";
  const isImage = e.layoutPath && !e.layoutPath.endsWith(".pdf");
  const wa = whatsappLink(`Hello PlyMall, I want the actual estimate and best price for my interior estimate ${e.ref}.`);
  return (
    <article className="estimate-sheet border border-line bg-white p-6 sm:p-10 print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-line pb-6">
        <div>
          <p className="text-[20px] font-semibold tracking-wide">PlyMall</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-muted">by Purvanchal Panels</p>
          <p className="mt-2 text-[12px] text-muted">Lucknow · {site.phoneDisplay}</p>
        </div>
        <div className="text-right text-[13px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{admin ? "Estimate (internal breakup)" : "Interior estimate"}</p>
          <p className="mt-1 text-[16px] font-semibold">{e.ref}</p>
          <p className="text-muted">{date(e.updatedAt)}</p>
        </div>
      </header>

      <section className="grid gap-1 border-b border-line py-5 text-[14px]">
        <p>
          <span className="text-muted">For: </span>
          <b>{e.customer.name}</b>
          {admin && (
            <>
              {" "}· <a href={`tel:+91${e.customer.phone}`} className="underline">{e.customer.phone}</a>
            </>
          )}
        </p>
        <p className="text-muted">{[e.customer.address, e.customer.locality, e.customer.city, e.customer.pincode].filter(Boolean).join(", ")}</p>
      </section>

      {e.lines.length === 0 ? (
        <p className="py-8 text-[14px] text-muted">No items were added to this estimate yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mt-5 w-full min-w-[560px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-muted">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Size × qty</th>
                <th className="py-2 pr-3">Material</th>
                {admin && <th className="py-2 pr-3 text-right">Cost</th>}
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {e.lines.map((l, i) => (
                <tr key={i} className="border-b border-line align-top">
                  <td className="py-3 pr-3 text-muted">{i + 1}</td>
                  <td className="py-3 pr-3">
                    <b>{l.itemName}</b>
                    {l.input.label && <span className="block text-muted">{l.input.label}</span>}
                  </td>
                  <td className="py-3 pr-3">
                    {l.size} × {l.input.qty}
                    <span className="block text-muted">
                      {l.quantity} {l.unit}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    {[l.boardName, l.finishName].filter(Boolean).join(" + ")}
                    {admin && (
                      <ul className="mt-2 space-y-0.5 text-[12px] text-muted">
                        {l.materials.map((m) => (
                          <li key={m.key}>
                            {m.name}
                            {m.sqft > 0 && (
                              <>
                                : {m.sqft} sq ft (~{m.sheets} sheet{m.sheets === 1 ? "" : "s"}) × {inr(m.perSqft)}/sq ft
                              </>
                            )}{" "}
                            = <b className="text-ink">{inr(m.amount)}</b>
                            {m.source === "site" ? " · site price" : m.key === "consumables" ? "" : " · market price"}
                          </li>
                        ))}
                        <li>
                          Hardware & accessories = <b className="text-ink">{inr(l.hardware)}</b>
                          <ul className="ml-3 list-disc pl-3">
                            {hardwareRows(l).map((h, k) => (
                              <li key={k}>
                                {h.name}: {h.count} × {inr(h.price)} = {inr(h.amount)}
                                {h.source === "site" ? " · site price" : h.source === "edited" ? " · edited" : ""}
                              </li>
                            ))}
                          </ul>
                        </li>
                        <li>Carpenter = <b className="text-ink">{inr(l.carpenter)}</b></li>
                      </ul>
                    )}
                  </td>
                  {admin && (
                    <td className="py-3 pr-3 text-right">
                      {inr(l.cost)}
                      <span className="block text-[12px] text-muted">+ margin {inr(l.margin)}</span>
                    </td>
                  )}
                  <td className="py-3 text-right font-semibold">{inr(l.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {e.lines.length > 0 && (
        <section className="ml-auto mt-6 max-w-sm space-y-1.5 text-[14px]">
          {admin && (
            <>
              <Row label="Material" value={inr(e.totals.material)} />
              <Row label="Hardware & accessories" value={inr(e.totals.hardware)} />
              <Row label="Carpenter" value={inr(e.totals.carpenter)} />
              <Row label="Total cost" value={inr(e.totals.cost)} />
              <Row label={`Margin (${e.marginPct}%)`} value={inr(e.totals.margin)} />
            </>
          )}
          <div className="flex justify-between border-t border-ink pt-2 text-[18px] font-semibold">
            <span>{admin ? "Price to customer" : "Estimated total"}</span>
            <span>{inr(e.totals.price)}</span>
          </div>
          {!admin && <p className="text-right text-[12px] text-muted">Material, hardware and making included.</p>}
        </section>
      )}

      {layoutHref && (
        <section className="mt-8 border-t border-line pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Your layout</p>
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={layoutHref} alt="Uploaded layout" className="mt-3 max-h-[520px] w-auto border border-line" />
          ) : (
            <a href={layoutHref} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[14px] underline">
              Open the layout PDF{e.layoutName ? ` (${e.layoutName})` : ""}
            </a>
          )}
          {admin && e.layoutNote && <p className="mt-2 text-[13px] text-muted">Layout reader: {e.layoutNote}</p>}
        </section>
      )}

      <section className="mt-8 border-t border-line pt-6 text-[13px]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Notes</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          {ESTIMATE_NOTES.map((n) => (
            <li key={n}>{n}</li>
          ))}
          <li className="text-ink">
            For the <b>actual estimate and final price</b>, call or WhatsApp our customer care on <b>{site.phoneDisplay}</b> and quote {e.ref}.
          </li>
        </ul>
        {!admin && (
          <div className="mt-5 flex flex-wrap gap-3 print:hidden">
            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center bg-[#25D366] px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white hover:opacity-90">
              WhatsApp us
            </a>
            <a href={site.phoneHref} className="inline-flex h-11 items-center bg-ink px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#3a4047]">
              Call {site.phoneDisplay}
            </a>
          </div>
        )}
      </section>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted">{label}</span>
      <span>{value}</span>
    </div>
  );
}
