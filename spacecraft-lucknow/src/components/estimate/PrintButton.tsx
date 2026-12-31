"use client";

/** Opens the browser's print window, where the estimate can be saved as a PDF. */
export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center border border-ink bg-white px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink hover:bg-ink hover:text-white print:hidden"
    >
      {label}
    </button>
  );
}
