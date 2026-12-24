"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createCatalogueUpload, finishCatalogueUpload } from "@/actions/admin";

/** Upload (or replace) a catalogue PDF straight to storage with a one-time link. */
export function PdfUploader({ catalogueId, hasFile }: { catalogueId: string; hasFile: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setStatus("Uploading… large PDFs can take a minute.");
    const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
    const start = await createCatalogueUpload(catalogueId, type, file.size);
    if ("error" in start && start.error) {
      setStatus(start.error);
      setBusy(false);
      return;
    }
    const { signedUrl, path } = start as { signedUrl: string; path: string };
    const res = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": "application/pdf", "x-upsert": "false" }, body: file });
    if (!res.ok) {
      setStatus(`Upload failed (${res.status}). Please try again.`);
      setBusy(false);
      return;
    }
    const finish = await finishCatalogueUpload(catalogueId, path, file.size);
    if ("error" in finish && finish.error) {
      setStatus(finish.error);
      setBusy(false);
      return;
    }
    setStatus("PDF uploaded.");
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <label
        className={`inline-flex h-10 cursor-pointer items-center border border-dashed border-accent/60 px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-deep hover:bg-accent/10 ${busy ? "pointer-events-none opacity-50" : ""}`}
      >
        {busy ? "Uploading…" : hasFile ? "Replace PDF" : "Upload PDF"}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      <span className="text-[12px] text-muted">PDF · max 50 MB</span>
      {status && <p role="status" className="w-full text-[13px] text-ink">{status}</p>}
    </div>
  );
}
