"use client";

import { useTransition } from "react";

export type ReportTable = { title: string; head: string[]; rows: (string | number)[][] };

/** "Download Excel": every report table as its own sheet. */
export function ReportDownload({ tables, name }: { tables: ReportTable[]; name: string }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className="flex h-10 items-center border border-line px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-ink/40 disabled:opacity-50"
      onClick={() =>
        start(async () => {
          const { default: writeXlsxFile } = await import("write-excel-file/browser");
          const sheets = tables.map((t) => ({
            sheet: t.title,
            stickyRowsCount: 1,
            columns: t.head.map((_, i) => ({ width: i ? 16 : 48 })),
            data: [t.head.map((h) => ({ value: h, fontWeight: "bold" as const })), ...t.rows.map((r) => r.map((value) => ({ value })))],
          }));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const blob = await writeXlsxFile(sheets as any).toBlob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        })
      }
    >
      {busy ? "Preparing…" : "Download Excel"}
    </button>
  );
}
