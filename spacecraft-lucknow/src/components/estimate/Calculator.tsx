"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readUploadedLayout, startDraft, uploadLayout, type SubmitInput } from "@/actions/estimate";
import { lineComplete, type Catalog, type LineInput } from "@/lib/estimate";
import { inputClass, labelClass } from "@/components/shop/bits";

type Row = LineInput & { id: number };
type Draft = { ref: string; token: string };

const btn =
  "inline-flex h-12 items-center justify-center gap-2 bg-ink px-7 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#3a4047] disabled:opacity-50";
const ghost = "inline-flex h-10 items-center border border-line bg-white px-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink hover:border-ink";

/**
 * Interior cost calculator: items and sizes (or a layout) first, then name, mobile and address
 * on "Get my detailed estimate", then the saved estimate. Prices appear only on the estimate.
 */
export function Calculator({
  catalog,
  layoutReader,
  submit,
  admin = false,
}: {
  catalog: Catalog;
  layoutReader: boolean;
  submit: (i: SubmitInput) => Promise<{ ref: string; token: string } | { error: string }>;
  admin?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [askDetails, setAskDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [layoutMsg, setLayoutMsg] = useState("");
  const nextId = useRef(1);
  const fileInput = useRef<HTMLInputElement>(null);
  const detailsBox = useRef<HTMLDivElement>(null);

  const dimsOf = (item: string) => catalog.items.find((i) => i.key === item)?.dims;
  const ready = rows.filter((r) => lineComplete(dimsOf(r.item), r));

  useEffect(() => {
    if (askDetails) detailsBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [askDetails]);

  function add(item: string, w = 0, h = 0, qty = 1, label = "") {
    const t = catalog.items.find((i) => i.key === item);
    if (!t) return;
    setRows((r) => [...r, { id: nextId.current++, item, w, h, qty, label, board: t.defaultBoard, finish: t.defaultFinish }]);
  }
  const update = (id: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function onLayout(file: File | undefined) {
    if (!file) return;
    setLayoutMsg(layoutReader ? "Uploading and reading your layout… this can take up to a minute." : "Uploading your layout…");
    setBusy(true);
    try {
      let d = draft;
      if (!d) {
        const res = await startDraft();
        if ("error" in res) throw new Error(res.error);
        d = res;
        setDraft(res);
      }
      const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
      const up = await uploadLayout(d.ref, d.token, type, file.size);
      if ("error" in up) throw new Error(up.error);
      const res = await fetch(up.signedUrl!, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body: file });
      if (!res.ok) throw new Error("The layout did not upload. Please try again.");
      const read = await readUploadedLayout(d.ref, d.token, up.path!, file.name);
      if ("error" in read) throw new Error(`Layout attached. ${read.error}`);
      if (read.found.length) {
        read.found.forEach((f) => add(f.item, f.w, f.h, f.qty, f.label));
        setLayoutMsg(`Layout attached. We added ${read.found.length} item${read.found.length > 1 ? "s" : ""} from it: please check the sizes below.${read.note ? ` (${read.note})` : ""}`);
      } else {
        setLayoutMsg(
          layoutReader
            ? `Layout attached, but no sizes could be read from it${read.note ? ` (${read.note})` : ""}. Please add the items and sizes below.`
            : "Layout attached. Our team will check it. Please add the items and sizes below for the estimate.",
        );
      }
    } catch (err) {
      setLayoutMsg(err instanceof Error ? err.message : "The layout did not upload.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function onGetEstimate() {
    setError("");
    if (!rows.length) return setError("Please add at least one item.");
    if (ready.length < rows.length) return setError("Please fill in the size of every item, or remove the ones you do not need.");
    setAskDetails(true);
  }

  async function onDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await submit({
        name: String(fd.get("name") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        address: String(fd.get("address") ?? ""),
        locality: String(fd.get("locality") ?? ""),
        pincode: String(fd.get("pincode") ?? ""),
        lines: ready.map((r) => ({ item: r.item, w: r.w, h: r.h, qty: r.qty, board: r.board, finish: r.finish, label: r.label })),
        ref: draft?.ref,
        token: draft?.token,
      });
      if ("error" in res) throw new Error(res.error);
      router.push(admin ? `/admin/estimates/${res.ref}` : `/estimate/${res.ref}?t=${res.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="border border-line bg-white p-5 sm:p-6">
        <p className="text-[14px] font-semibold">Have a layout or floor plan?</p>
        <p className="mt-1 text-[13px] text-muted">
          {layoutReader
            ? "Upload it (JPG, PNG or PDF, up to 10 MB). If sizes are written on it, we fill them in for you."
            : "Upload it (JPG, PNG or PDF, up to 10 MB) and it is attached to your estimate. Then add the items and sizes below."}
        </p>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-3 block text-[13px]" disabled={busy} onChange={(e) => onLayout(e.target.files?.[0])} />
        {layoutMsg && <p className="mt-3 text-[13px] text-ink">{layoutMsg}</p>}
      </div>

      <p className="mt-8 text-[14px] font-semibold">What do you want made? Tap to add</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {catalog.items.map((t) => (
          <button key={t.key} type="button" onClick={() => add(t.key)} className={ghost}>
            + {t.name}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {rows.length === 0 && <p className="border border-dashed border-line p-6 text-center text-[14px] text-muted">No items yet. Tap an item above to add it.</p>}
        {rows.map((r) => {
          const t = catalog.items.find((i) => i.key === r.item)!;
          return (
            <div key={r.id} className="border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold">{t.name}</p>
                  <p className="text-[12px] text-muted">{t.hint}</p>
                </div>
                <button type="button" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} className="text-[12px] text-muted underline hover:text-red-700">
                  Remove
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
                <label className="block">
                  <span className={labelClass}>{t.dims === "len" ? "Running ft" : "Width (ft)"}</span>
                  <input type="number" min={0} step="0.25" inputMode="decimal" value={r.w || ""} onChange={(e) => update(r.id, { w: Number(e.target.value) })} className={inputClass} />
                </label>
                {t.dims !== "len" && (
                  <label className="block">
                    <span className={labelClass}>{t.dims === "wl" ? "Length (ft)" : "Height (ft)"}</span>
                    <input type="number" min={0} step="0.25" inputMode="decimal" value={r.h || ""} onChange={(e) => update(r.id, { h: Number(e.target.value) })} className={inputClass} />
                  </label>
                )}
                <label className="block">
                  <span className={labelClass}>Quantity</span>
                  <input type="number" min={1} max={100} step={1} inputMode="numeric" value={r.qty || ""} onChange={(e) => update(r.id, { qty: Number(e.target.value) })} className={inputClass} />
                </label>
                {t.boards.length > 0 && (
                  <label className="col-span-2 block">
                    <span className={labelClass}>Plywood</span>
                    <select value={r.board} onChange={(e) => update(r.id, { board: e.target.value })} className={inputClass}>
                      {t.boards.map((b) => (
                        <option key={b} value={b}>{catalog.boards.find((x) => x.key === b)?.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {t.finishes.length > 0 && (
                  <label className="col-span-2 block">
                    <span className={labelClass}>Finish</span>
                    <select value={r.finish} onChange={(e) => update(r.id, { finish: e.target.value })} className={inputClass}>
                      {t.finishes.map((f) => (
                        <option key={f} value={f}>{catalog.finishes.find((x) => x.key === f)?.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="col-span-2 block sm:col-span-6">
                  <span className={labelClass}>Room / note (optional)</span>
                  <input value={r.label ?? ""} maxLength={60} placeholder="e.g. Master bedroom" onChange={(e) => update(r.id, { label: e.target.value })} className={inputClass} />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {!askDetails ? (
        <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-4 border border-line bg-white/95 p-5 backdrop-blur">
          <p className="text-[14px] text-muted">
            {rows.length ? `${rows.length} item${rows.length > 1 ? "s" : ""} added.` : "Add the items you want made."} Your estimate includes material, hardware and making.
          </p>
          <button type="button" onClick={onGetEstimate} disabled={busy || !rows.length} className={btn}>
            Get my detailed estimate
          </button>
        </div>
      ) : (
        <div ref={detailsBox} className="mt-8 border-2 border-ink bg-white p-6 sm:p-8">
          <h2 className="display text-[1.8rem]">Almost done: where should we send it?</h2>
          <p className="mt-2 text-[14px] text-muted">Your detailed estimate opens right after this. We also use these details to call you for the site visit.</p>
          <form onSubmit={onDetails} className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Full name</span>
              <input name="name" required autoComplete="name" maxLength={80} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Mobile number</span>
              <input name="phone" required inputMode="numeric" autoComplete="tel" maxLength={14} placeholder="10-digit mobile" className={inputClass} />
            </label>
            <label className="block sm:col-span-2">
              <span className={labelClass}>House / flat no., building, street</span>
              <input name="address" required autoComplete="address-line1" maxLength={160} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Area / locality</span>
              <input name="locality" required autoComplete="address-level3" maxLength={100} placeholder="e.g. Gomti Nagar" className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>PIN code</span>
              <input name="pincode" required inputMode="numeric" autoComplete="postal-code" maxLength={6} pattern="[1-9][0-9]{5}" className={inputClass} />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <button type="submit" disabled={busy} className={btn}>
                {busy ? "Preparing your estimate…" : "Show my estimate"}
              </button>
              <button type="button" onClick={() => setAskDetails(false)} disabled={busy} className="text-[13px] text-muted underline">
                Back to items
              </button>
            </div>
          </form>
        </div>
      )}
      {error && <p className="mt-4 text-[14px] text-red-700">{error}</p>}
    </div>
  );
}
