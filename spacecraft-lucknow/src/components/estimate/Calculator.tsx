"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { readUploadedLayout, saveEstimate, uploadLayout, type StartInput, type StartResult } from "@/actions/estimate";
import { quickPrice, type LineInput, type PublicRates } from "@/lib/estimate";
import { inputClass, labelClass } from "@/components/shop/bits";

type Row = LineInput & { id: number };
type Session = { ref: string; token: string; rates: PublicRates; layoutReader: boolean };

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const btn =
  "inline-flex h-12 items-center justify-center gap-2 bg-ink px-7 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-[#3a4047] disabled:opacity-50";
const ghost = "inline-flex h-10 items-center border border-line bg-white px-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink hover:border-ink";

/**
 * Interior cost calculator: customer details first, then items and sizes (or a layout),
 * then the saved estimate. Only all-in prices are shown here.
 */
export function Calculator({ start, admin = false }: { start: (i: StartInput) => Promise<StartResult>; admin?: boolean }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [layoutMsg, setLayoutMsg] = useState("");
  const nextId = useRef(1);
  const fileInput = useRef<HTMLInputElement>(null);

  async function onDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await start({
        name: String(fd.get("name") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        address: String(fd.get("address") ?? ""),
        locality: String(fd.get("locality") ?? ""),
        pincode: String(fd.get("pincode") ?? ""),
      });
      if ("error" in res) setError(res.error);
      else {
        setSession(res);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function add(item: string, w = 0, h = 0, qty = 1, label = "") {
    if (!session) return;
    const t = session.rates.items.find((i) => i.key === item);
    if (!t) return;
    setRows((r) => [...r, { id: nextId.current++, item, w, h, qty, label, board: t.defaultBoard, finish: t.defaultFinish }]);
  }
  const update = (id: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function onLayout(file: File | undefined) {
    if (!file || !session) return;
    setLayoutMsg(session.layoutReader ? "Uploading and reading your layout… this can take up to a minute." : "Uploading your layout…");
    setBusy(true);
    try {
      const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
      const up = await uploadLayout(session.ref, session.token, type, file.size);
      if ("error" in up) throw new Error(up.error);
      const res = await fetch(up.signedUrl!, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body: file });
      if (!res.ok) throw new Error("The layout did not upload. Please try again.");
      const read = await readUploadedLayout(session.ref, session.token, up.path!, file.name);
      if ("error" in read) throw new Error(`Layout attached. ${read.error}`);
      if (read.found.length) {
        read.found.forEach((f) => add(f.item, f.w, f.h, f.qty, f.label));
        setLayoutMsg(`Layout attached. We added ${read.found.length} item${read.found.length > 1 ? "s" : ""} from it: please check the sizes below.${read.note ? ` (${read.note})` : ""}`);
      } else {
        setLayoutMsg(
          session.layoutReader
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

  async function onSave() {
    if (!session || busy) return;
    const lines = rows.filter((r) => quickPrice(session.rates, r) > 0);
    if (!lines.length) return setError("Please add at least one item with its size.");
    setBusy(true);
    setError("");
    try {
      const res = await saveEstimate(session.ref, session.token, lines.map((r) => ({ item: r.item, w: r.w, h: r.h, qty: r.qty, board: r.board, finish: r.finish, label: r.label })));
      if ("error" in res) throw new Error(res.error);
      router.push(admin ? `/admin/estimates/${session.ref}` : `/estimate/${session.ref}?t=${session.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The estimate could not be saved.");
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <form onSubmit={onDetails} className="mx-auto max-w-2xl border border-line bg-white p-6 sm:p-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Step 1 of 2</p>
        <h2 className="display mt-2 text-[2rem]">Your details</h2>
        <p className="mt-2 text-[14px] text-muted">We need these to prepare your estimate and to call you for the site visit.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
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
        </div>
        {error && <p className="mt-5 text-[14px] text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className={`${btn} mt-7 w-full sm:w-auto`}>
          {busy ? "Please wait…" : "Continue to estimate"}
        </button>
      </form>
    );
  }

  const { rates } = session;
  const total = rows.reduce((s, r) => s + quickPrice(rates, r), 0);

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Step 2 of 2</p>
      <h2 className="display mt-2 text-[2rem]">What do you want made?</h2>

      <div className="mt-6 border border-line bg-white p-5 sm:p-6">
        <p className="text-[14px] font-semibold">Have a layout or floor plan?</p>
        <p className="mt-1 text-[13px] text-muted">
          {session.layoutReader
            ? "Upload it (JPG, PNG or PDF, up to 10 MB). If sizes are written on it, we fill them in for you."
            : "Upload it (JPG, PNG or PDF, up to 10 MB) and it is attached to your estimate. Then add the items and sizes below."}
        </p>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-3 block text-[13px]" disabled={busy} onChange={(e) => onLayout(e.target.files?.[0])} />
        {layoutMsg && <p className="mt-3 text-[13px] text-ink">{layoutMsg}</p>}
      </div>

      <p className="mt-8 text-[14px] font-semibold">Add items</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {rates.items.map((t) => (
          <button key={t.key} type="button" onClick={() => add(t.key)} className={ghost}>
            + {t.name}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {rows.length === 0 && <p className="border border-dashed border-line p-6 text-center text-[14px] text-muted">No items yet. Tap an item above to add it.</p>}
        {rows.map((r) => {
          const t = rates.items.find((i) => i.key === r.item)!;
          const price = quickPrice(rates, r);
          return (
            <div key={r.id} className="border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold">{t.name}</p>
                  <p className="text-[12px] text-muted">{t.hint}</p>
                </div>
                <div className="text-right">
                  <p className="text-[18px] font-semibold">{price ? inr(price) : "—"}</p>
                  <button type="button" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} className="text-[12px] text-muted underline hover:text-red-700">
                    Remove
                  </button>
                </div>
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
                        <option key={b} value={b}>{rates.boards.find((x) => x.key === b)?.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {t.finishes.length > 0 && (
                  <label className="col-span-2 block">
                    <span className={labelClass}>Finish</span>
                    <select value={r.finish} onChange={(e) => update(r.id, { finish: e.target.value })} className={inputClass}>
                      {t.finishes.map((f) => (
                        <option key={f} value={f}>{rates.finishes.find((x) => x.key === f)?.name}</option>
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

      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-4 border border-line bg-white/95 p-5 backdrop-blur">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Approximate total</p>
          <p className="display text-[2rem]">{inr(total)}</p>
          <p className="text-[12px] text-muted">Material, hardware and making included.</p>
        </div>
        <button type="button" onClick={onSave} disabled={busy || !total} className={btn}>
          {busy ? "Please wait…" : "Get my detailed estimate"}
        </button>
      </div>
      {error && <p className="mt-4 text-[14px] text-red-700">{error}</p>}
    </div>
  );
}
