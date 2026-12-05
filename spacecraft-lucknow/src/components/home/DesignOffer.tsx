"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFloorPlanUpload, submitDesignRequest } from "@/actions/design";

/**
 * Free 3D interior design offer.
 *  - <DesignOffer autoOpen /> sits on the homepage and opens once, shortly
 *    after the page loads (not again for a few days after it is closed).
 *  - Any <OpenDesignOffer> button on the page opens it too.
 * Step 1 shows the offer, step 2 the form (name, mobile, carpet area, floor plan).
 */

const OPEN_EVENT = "plymall:open-design-offer";
const SEEN_KEY = "plymall-3d-offer-seen";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000; // show again after 3 days

export function openDesignOffer() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function OpenDesignOffer({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={openDesignOffer} className={className}>
      {children}
    </button>
  );
}

type Step = "offer" | "form" | "done";

const field =
  "mt-1.5 h-12 w-full border border-line bg-white px-3.5 text-[16px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-ink";
const label = "text-[11px] font-semibold uppercase tracking-[0.18em] text-muted";

export function DesignOffer({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("offer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // Open when a button asks, and (homepage only) once on first visit.
  useEffect(() => {
    const onOpen = () => {
      setStep((s) => (s === "done" ? "done" : "form"));
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);

    let timer: number | undefined;
    if (autoOpen) {
      let seen = 0;
      try {
        seen = Number(localStorage.getItem(SEEN_KEY) ?? 0);
      } catch {}
      if (!seen || Date.now() - seen > SNOOZE_MS) {
        timer = window.setTimeout(() => setOpen(true), 1200);
      }
    }
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
      if (timer) window.clearTimeout(timer);
    };
  }, [autoOpen]);

  // While open: remember it was seen, lock page scroll, close on Escape.
  useEffect(() => {
    if (!open) return;
    try {
      localStorage.setItem(SEEN_KEY, String(Date.now()));
    } catch {}
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (step === "form") firstField.current?.focus();
    else closeBtn.current?.focus();
  }, [open, step]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      let floorPlanPath: string | undefined;
      if (file) {
        const start = await createFloorPlanUpload(file.type, file.size);
        if ("error" in start) throw new Error(start.error);
        const res = await fetch(start.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type, "x-upsert": "false" },
          body: file,
        });
        if (!res.ok) throw new Error("The floor plan did not upload. Please try again, or remove it and send.");
        floorPlanPath = start.path;
      }
      const result = await submitDesignRequest({
        name: String(fd.get("name") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        carpetArea: String(fd.get("area") ?? ""),
        propertyType: String(fd.get("type") ?? ""),
        notes: "",
        floorPlanPath,
        floorPlanName: file?.name,
      });
      if ("error" in result) throw new Error(result.error);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setError("");
    if (f && !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(f.type)) {
      setError("Please choose a JPG, PNG or PDF file for the floor plan.");
      e.target.value = "";
      return setFile(null);
    }
    if (f && f.size > 10 * 1024 * 1024) {
      setError("The floor plan must be 10 MB or smaller.");
      e.target.value = "";
      return setFile(null);
    }
    setFile(f);
  }

  if (!open) return null;

  // Rendered at the top of the page (outside <main>) so it sits above the header, ribbon and WhatsApp button.
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-[#1f2328]/45"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="design-offer-title"
        className="relative max-h-[92svh] w-full max-w-[560px] overflow-y-auto border border-line bg-white shadow-[0_30px_80px_-20px_rgba(31,35,40,0.45)]"
      >
        <button
          ref={closeBtn}
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center text-muted hover:text-ink"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 3l12 12M15 3L3 15" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>

        {step === "offer" && (
          <div>
            <RoomSketch />
            <div className="p-7 sm:p-9">
              <p className="eyebrow">Free for your home</p>
              <h2 id="design-offer-title" className="display mt-3 text-[clamp(2rem,6vw,2.7rem)]">
                See how your home will look before actually making it.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                Share a few details about your property and our design team will prepare a free 3D interior design
                for it.
              </p>
              <button
                type="button"
                onClick={() => setStep("form")}
                className="mt-7 flex h-13 w-full items-center justify-center bg-ink py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-accent-deep"
              >
                Click to get free 3D interior design
              </button>
              <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full py-2 text-[13px] text-muted hover:text-ink">
                Maybe later
              </button>
            </div>
          </div>
        )}

        {step === "form" && (
          <form onSubmit={onSubmit} className="p-7 sm:p-9" noValidate={false}>
            <p className="eyebrow">Free 3D interior design</p>
            <h2 id="design-offer-title" className="display mt-3 pr-8 text-[clamp(1.8rem,5vw,2.3rem)]">
              Tell us about your property
            </h2>

            <div className="mt-6 grid gap-5">
              <div>
                <label htmlFor="do-name" className={label}>Your name</label>
                <input ref={firstField} id="do-name" name="name" required minLength={2} maxLength={80} autoComplete="name" className={field} />
              </div>
              <div>
                <label htmlFor="do-phone" className={label}>Mobile number</label>
                <div className="mt-1.5 flex">
                  <span className="flex h-12 items-center border border-r-0 border-line bg-beige px-3 text-[15px] text-muted">+91</span>
                  <input
                    id="do-phone"
                    name="phone"
                    type="tel"
                    required
                    inputMode="numeric"
                    autoComplete="tel-national"
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                    title="10-digit mobile number"
                    placeholder="10-digit number"
                    className={`${field} mt-0`}
                  />
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="do-area" className={label}>Carpet area (sq ft)</label>
                  <input id="do-area" name="area" inputMode="numeric" pattern="[0-9,]{2,7}" placeholder="e.g. 1200" className={field} />
                </div>
                <div>
                  <label htmlFor="do-type" className={label}>Property</label>
                  <select id="do-type" name="type" defaultValue="" className={field}>
                    <option value="">Select (optional)</option>
                    {["1 BHK", "2 BHK", "3 BHK", "4 BHK or more", "Villa / independent house", "Office", "Shop / showroom", "Salon", "Other"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <p className={label}>Floor plan (if available)</p>
                <label
                  htmlFor="do-plan"
                  className="mt-1.5 flex cursor-pointer items-center justify-between gap-3 border border-dashed border-ink/30 bg-ivory px-4 py-4 text-[14px] text-ink hover:border-ink"
                >
                  <span className="truncate">{file ? file.name : "Upload a photo or PDF of the floor plan"}</span>
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{file ? "Change" : "Choose"}</span>
                </label>
                <input id="do-plan" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onFile} className="sr-only" />
                {file && (
                  <button type="button" onClick={() => setFile(null)} className="mt-1.5 text-[12px] text-muted underline underline-offset-4 hover:text-ink">
                    Remove file
                  </button>
                )}
                <p className="mt-1.5 text-[12px] text-muted">JPG, PNG or PDF, up to 10 MB. No plan? Send the request anyway.</p>
              </div>
            </div>

            {error && <p role="alert" className="mt-5 border border-red-700/30 bg-red-50 p-3 text-[14px] text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="mt-7 w-full bg-ink py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-accent-deep disabled:opacity-60"
            >
              {busy ? (file ? "Uploading…" : "Sending…") : "Get my free 3D design"}
            </button>
            <p className="mt-3 text-center text-[12px] text-muted">
              We use your number only to contact you about this design.
            </p>
          </form>
        )}

        {step === "done" && (
          <div className="p-7 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-beige text-ink">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
            <h2 id="design-offer-title" className="display mt-5 text-[2.2rem]">Request received</h2>
            <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
              Thank you. Our design team will call you on the number you shared to understand your space.
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-7 bg-ink px-8 py-3.5 text-[12px] font-semibold uppercase tracking-[0.2em] text-white hover:bg-accent-deep"
            >
              Continue browsing
            </button>
          </div>
        )}
      </div>
    </div>
  ,
    document.body,
  );
}

/** A simple line drawing of a room in 3D, so the offer is clear at a glance. */
export function RoomSketch({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-[#eef0f2] via-[#f8f9fa] to-[#dfe3e7] ${className}`}>
      <svg viewBox="0 0 560 220" className="block h-auto w-full" aria-hidden="true">
        <g fill="none" stroke="#9aa1a8" strokeWidth="1.2">
          {/* room box */}
          <path d="M120 40 L440 40 L520 190 L40 190 Z" fill="#ffffff" fillOpacity="0.55" />
          <path d="M120 40 L120 150 L440 150 L440 40" />
          <path d="M120 150 L40 190 M440 150 L520 190" />
          {/* floor planks */}
          <path d="M160 150 L110 190 M200 150 L180 190 M240 150 L250 190 M280 150 L320 190 M320 150 L390 190 M360 150 L460 190 M400 150 L500 180" stroke="#c7ccd1" />
        </g>
        {/* window */}
        <rect x="300" y="62" width="96" height="58" fill="#e6ebef" stroke="#8b939b" strokeWidth="1.2" />
        <path d="M348 62 V120 M300 91 H396" stroke="#8b939b" strokeWidth="1" />
        {/* wall panel */}
        <g stroke="#a9b0b6" strokeWidth="1">
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1={140 + i * 14} y1="58" x2={140 + i * 14} y2="148" />
          ))}
        </g>
        {/* sofa */}
        <path d="M170 132 h120 v-20 h-120 z" fill="#5f6670" />
        <path d="M162 150 v-28 h12 v20 h112 v-20 h12 v28 z" fill="#4a5056" />
        {/* lamp */}
        <path d="M412 150 V92" stroke="#4a5056" strokeWidth="2" />
        <path d="M398 92 h28 l-6 -16 h-16 z" fill="#c9ced3" stroke="#6e757c" />
        {/* rug */}
        <ellipse cx="240" cy="172" rx="90" ry="11" fill="#dfe3e7" />
        {/* 3D tag */}
        <g>
          <rect x="18" y="16" width="86" height="30" rx="15" fill="#1f2328" />
          <text x="61" y="36" textAnchor="middle" fontFamily="ui-sans-serif, system-ui" fontSize="13" fontWeight="700" fill="#ffffff" letterSpacing="2">
            FREE 3D
          </text>
        </g>
      </svg>
    </div>
  );
}
