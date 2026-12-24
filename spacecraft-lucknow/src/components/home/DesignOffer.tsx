"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { checkPincode, createFloorPlanUpload, submitDesignRequest } from "@/actions/design";
import type { PinResult } from "@/lib/pincode";
import { Room3D } from "@/components/home/Room3D";

/**
 * Free 3D interior design offer.
 *  - <DesignOffer autoOpen /> sits on the homepage and opens once, shortly
 *    after the page loads (not again for a few days after it is closed).
 *  - Any <OpenDesignOffer> button on the page opens it too.
 * Step 1 shows the offer, step 2 the form (name, mobile, property address with a
 * checked PIN code, carpet area, floor plan).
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

/** Mounted once in the site layout: auto-opens on the homepage only. */
export function SiteDesignOffer() {
  return <DesignOffer autoOpen={usePathname() === "/"} />;
}

export function DesignOffer({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("offer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pin, setPin] = useState("");
  const [pinInfo, setPinInfo] = useState<PinResult | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const pinAsked = useRef("");
  const firstField = useRef<HTMLInputElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // Open when a button asks, and (homepage only) once on first visit.
  useEffect(() => {
    const onOpen = () => {
      setStep((s) => (s === "done" ? "done" : "form"));
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);

    // Any link to "#estimate" (header "Get estimate", footer…) opens the form in place.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (link?.getAttribute("href")?.endsWith("#estimate")) {
        e.preventDefault();
        onOpen();
      }
    };
    document.addEventListener("click", onClick, true);
    if (window.location.hash === "#estimate") onOpen();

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
      document.removeEventListener("click", onClick, true);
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

  // Check the PIN with India Post as soon as 6 digits are typed.
  async function onPin(value: string) {
    const v = value.replace(/\D/g, "").slice(0, 6);
    setPin(v);
    setError("");
    if (v.length < 6) {
      pinAsked.current = "";
      return setPinInfo(null);
    }
    if (pinAsked.current === v) return;
    pinAsked.current = v;
    setPinBusy(true);
    try {
      const res = await checkPincode(v);
      if (pinAsked.current === v) setPinInfo(res);
    } catch {
      if (pinAsked.current === v) setPinInfo({ status: "unavailable", pin: v });
    } finally {
      if (pinAsked.current === v) setPinBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (pin.length !== 6) return setError("Please enter the 6-digit PIN code of the property.");
    if (pinInfo?.status === "missing") return setError("This PIN code does not exist. Please check the 6-digit PIN of the property.");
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
        addressLine: String(fd.get("address") ?? ""),
        locality: String(fd.get("locality") ?? ""),
        pincode: pin,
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
        className="absolute inset-0 bg-[#15171a]/55"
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
            <div className="relative">
              <Room3D />
              <span className="pointer-events-none absolute left-4 top-4 bg-ink px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white">Free 3D design</span>
              <span className="pointer-events-none absolute bottom-3 right-4 text-[11px] text-muted">Sample 3D model · drag to turn</span>
            </div>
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
                className="mt-7 flex h-13 w-full items-center justify-center btn-graphite py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-opacity hover:opacity-90"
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
              <fieldset className="grid gap-4 border-t border-line pt-5">
                <legend className="sr-only">Property address</legend>
                <p className={label} aria-hidden="true">Property address</p>
                <div>
                  <label htmlFor="do-address" className="text-[13px] text-muted">House / flat no., building, street</label>
                  <input id="do-address" name="address" required minLength={5} maxLength={160} autoComplete="address-line1" placeholder="e.g. B-204, Shalimar Gallant, Vibhuti Khand" className={field} />
                </div>
                <div className="grid gap-4 sm:grid-cols-[1fr_150px]">
                  <div>
                    <label htmlFor="do-locality" className="text-[13px] text-muted">Area / locality</label>
                    <input
                      id="do-locality"
                      name="locality"
                      required
                      minLength={3}
                      maxLength={100}
                      autoComplete="address-level3"
                      list={pinInfo?.status === "found" ? "do-areas" : undefined}
                      placeholder="e.g. Gomti Nagar"
                      className={field}
                    />
                    {pinInfo?.status === "found" && (
                      <datalist id="do-areas">
                        {pinInfo.areas.map((a) => (
                          <option key={a} value={a} />
                        ))}
                      </datalist>
                    )}
                  </div>
                  <div>
                    <label htmlFor="do-pin" className="text-[13px] text-muted">PIN code</label>
                    <input
                      id="do-pin"
                      name="pincode"
                      required
                      inputMode="numeric"
                      autoComplete="postal-code"
                      pattern="[1-9][0-9]{5}"
                      maxLength={6}
                      title="6-digit PIN code"
                      placeholder="226010"
                      value={pin}
                      onChange={(e) => onPin(e.target.value)}
                      aria-describedby="do-pin-status"
                      aria-invalid={pinInfo?.status === "missing" || undefined}
                      className={`${field} ${pinInfo?.status === "missing" ? "border-red-700/60" : pinInfo?.status === "found" ? "border-emerald-700/50" : ""}`}
                    />
                  </div>
                </div>
                <p id="do-pin-status" aria-live="polite" className="-mt-1 min-h-[18px] text-[12.5px]">
                  {pinBusy ? (
                    <span className="text-muted">Checking PIN code…</span>
                  ) : pinInfo?.status === "found" ? (
                    <span className="text-emerald-800">
                      ✓ {pinInfo.district}, {pinInfo.state}
                    </span>
                  ) : pinInfo?.status === "missing" ? (
                    <span className="text-red-700">This PIN code does not exist. Please check it.</span>
                  ) : pinInfo?.status === "unavailable" ? (
                    <span className="text-muted">Could not check the PIN right now. You can still send the request.</span>
                  ) : null}
                </p>
              </fieldset>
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
              disabled={busy || pinBusy}
              className="mt-7 w-full btn-graphite py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy ? (file ? "Uploading…" : "Sending…") : "Get my free 3D design"}
            </button>
            <p className="mt-3 text-center text-[12px] text-muted">
              We use your number and address only to contact you about this design.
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
              className="mt-7 btn-graphite px-8 py-3.5 text-[12px] font-semibold uppercase tracking-[0.2em] text-white hover:opacity-90"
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
