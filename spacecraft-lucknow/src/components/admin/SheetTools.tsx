"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { exportProducts, previewImport, runImport, sheetLists, type ImportSummary, type ProductFilter } from "@/actions/products-bulk";
import { SHEET_COLUMNS, MAX_SHEET_ROWS, rowsFromCells, type SheetRow } from "@/lib/product-sheet";

const btn = "flex h-10 items-center justify-center px-5 text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors disabled:opacity-50";
const solid = `${btn} bg-accent text-ivory hover:bg-accent-deep`;
const ghost = `${btn} border border-line text-ink hover:border-ink/40`;

const bold = (value: string) => ({ value, fontWeight: "bold" as const });
const widths = SHEET_COLUMNS.map((c) => ({ width: c.width }));

async function save(sheets: { sheet: string; data: unknown[][]; columns?: { width: number }[] }[], fileName: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await writeXlsxFile(sheets.map((s) => ({ ...s, stickyRowsCount: 1 })) as any).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const header = () => SHEET_COLUMNS.map((c) => bold(c.title));
const NUMERIC = new Set(["price", "sale", "gst"]);
/** Rates and GST as numbers (so Excel can add them up), everything else as text. */
const toCells = (rows: SheetRow[]) =>
  rows.map((r) => SHEET_COLUMNS.map((c) => (NUMERIC.has(c.key) && r[c.key] && !isNaN(Number(r[c.key])) ? Number(r[c.key]) : (r[c.key] ?? ""))));

/** "Download blank sheet": the Products sheet, how to fill it, and the category / brand names. */
export function TemplateButton() {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className={ghost}
      onClick={() =>
        start(async () => {
          const lists = await sheetLists();
          const cat = lists.categories[0]?.name ?? "PLYWOOD AND BOARD";
          const example: SheetRow[] = [
            { row: 2, name: "Example BWP Plywood", category: cat, brand: lists.brands[0] ?? "", thickness: "18mm", size: "8x4 ft", price: "2450", unit: "per sheet", show: "No" },
            { row: 3, name: "Example BWP Plywood", category: cat, brand: lists.brands[0] ?? "", thickness: "12mm", size: "8x4 ft", price: "1850", unit: "per sheet", show: "No" },
          ];
          const pairs = lists.categories.flatMap((c) => (c.subs.length ? c.subs.map((s) => [c.name, s]) : [[c.name, ""]]));
          await save(
            [
              { sheet: "Products", data: [header()], columns: widths },
              {
                sheet: "How to fill",
                data: [
                  [bold("Column"), bold("What to write")],
                  ...SHEET_COLUMNS.map((c) => [c.title, c.note]),
                  [],
                  [bold("One row = one option (size / thickness / finish). Rows with the same product name and category become one product with many options.")],
                  [bold("Photos are added later in the admin panel.")],
                  [],
                  [bold("Example (2 rows = 1 product with 2 thickness options):")],
                  header(),
                  ...toCells(example),
                ],
                columns: [{ width: 22 }, { width: 80 }, ...widths.slice(2)],
              },
              {
                sheet: "Lists",
                data: [
                  [bold("Category"), bold("Subcategory"), bold(""), bold("Brand")],
                  ...Array.from({ length: Math.max(pairs.length, lists.brands.length) }, (_, i) => [pairs[i]?.[0] ?? "", pairs[i]?.[1] ?? "", "", lists.brands[i] ?? ""]),
                ],
                columns: [{ width: 30 }, { width: 30 }, { width: 4 }, { width: 24 }],
              },
            ],
            "spacecraft-products-template.xlsx",
          );
        })
      }
    >
      {busy ? "Preparing…" : "Download blank sheet"}
    </button>
  );
}

/** "Download as Excel": the products in the current filter, one row per option, ready to edit and upload again. */
export function ExportButton({ filter, total }: { filter: ProductFilter; total: number }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="flex items-center gap-3">
      <button
        type="button"
        disabled={busy || !total}
        className={ghost}
        onClick={() =>
          start(async () => {
            setError("");
            const rows = await exportProducts(filter);
            if ("error" in rows) return setError(rows.error);
            const day = new Date().toISOString().slice(0, 10);
            await save([{ sheet: "Products", data: [header(), ...toCells(rows)], columns: widths }], `spacecraft-products-${day}.xlsx`);
          })
        }
      >
        {busy ? "Preparing…" : `Download ${total} as Excel`}
      </button>
      {error && <span role="alert" className="text-[13px] text-red-700">{error}</span>}
    </span>
  );
}

type Result = ImportSummary | { error: string } | null;

/** Upload an .xlsx: check it first, show what will change, then save. */
export function ImportSheet() {
  const [rows, setRows] = useState<SheetRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<Result>(null);
  const [busy, start] = useTransition();

  const read = (file: File) =>
    start(async () => {
      setResult(null);
      setRows(null);
      setFileName(file.name);
      if (!/\.xlsx$/i.test(file.name)) return setResult({ error: "Please choose an Excel .xlsx file. (In Excel: File › Save As › Excel Workbook. In Google Sheets: File › Download › .xlsx.)" });
      try {
        const { readSheet } = await import("read-excel-file/browser");
        const cells = (await readSheet(file)) as unknown[][];
        const parsed = rowsFromCells(cells);
        if (parsed.error) return setResult({ error: parsed.error });
        if (!parsed.rows.length) return setResult({ error: "The sheet has no product rows." });
        if (parsed.rows.length > MAX_SHEET_ROWS) return setResult({ error: `The sheet has ${parsed.rows.length} rows. Upload at most ${MAX_SHEET_ROWS} at a time (split it into two files).` });
        setRows(parsed.rows);
        setResult(await previewImport(parsed.rows));
      } catch {
        setResult({ error: "Could not read this file. Make sure it is an Excel .xlsx file and the first sheet has the products." });
      }
    });

  const summary = result && !("error" in result) ? result : null;
  return (
    <div className="grid gap-6">
      <label className="block cursor-pointer border-2 border-dashed border-line bg-white p-8 text-center hover:border-ink/40">
        <span className="block text-[15px] text-ink">{busy ? "Checking the sheet…" : fileName ? `Chosen: ${fileName} (click to choose another)` : "Click here to choose the Excel file"}</span>
        <span className="mt-1 block text-[13px] text-muted">.xlsx, up to {MAX_SHEET_ROWS} rows. Nothing is saved until you press Save.</span>
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) read(f);
            e.target.value = "";
          }}
        />
      </label>

      {result && "error" in result && <p role="alert" className="border border-red-600/40 p-4 text-[14px] text-red-700">{result.error}</p>}

      {summary && (
        <section className="border border-line bg-white p-5 sm:p-6">
          {summary.done ? (
            <p role="status" className="text-[15px] text-emerald-700">✓ {summary.done}</p>
          ) : (
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Check before saving</h2>
          )}
          <ul className="mt-4 grid gap-2 text-[14px] sm:grid-cols-2">
            <li>Rows in the sheet: <b>{summary.rows}</b></li>
            <li>New products: <b>{summary.newProducts}</b></li>
            <li>Products updated: <b>{summary.updatedProducts}</b></li>
            <li>Options (sizes / thickness): <b>{summary.newOptions}</b> new, <b>{summary.updatedOptions}</b> updated</li>
            {summary.newSubcategories.length > 0 && <li className="sm:col-span-2">New subcategories: {summary.newSubcategories.join(", ")}</li>}
            {summary.newBrands.length > 0 && <li className="sm:col-span-2">New brands: {summary.newBrands.join(", ")}</li>}
          </ul>

          {summary.errors.length > 0 && (
            <div className="mt-5">
              <p className="text-[14px] text-red-700">
                {summary.errors.length} problem{summary.errors.length === 1 ? "" : "s"} found. Fix {summary.errors.length === 1 ? "it" : "them"} in the sheet and choose the file again. Nothing was saved.
              </p>
              <ul className="mt-2 max-h-72 overflow-y-auto border border-line text-[13px]">
                {summary.errors.map((e, i) => (
                  <li key={i} className="border-b border-line px-3 py-2 last:border-0">
                    <b>Row {e.row}:</b> {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.sample.length > 0 && !summary.done && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-[13px]">
                <thead className="text-[11px] uppercase tracking-[0.14em] text-muted">
                  <tr><th className="py-2">Product</th><th>Category</th><th>Options</th><th></th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.sample.map((p, i) => (
                    <tr key={i}>
                      <td className="py-2">{p.name}</td><td>{p.category}</td><td>{p.options}</td>
                      <td className="text-muted">{p.isNew ? "new" : "update"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {summary.newProducts + summary.updatedProducts > summary.sample.length && (
                <p className="mt-2 text-[12px] text-muted">…and {summary.newProducts + summary.updatedProducts - summary.sample.length} more.</p>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {summary.ok && !summary.done && rows && (
              <button
                type="button"
                disabled={busy}
                className={solid}
                onClick={() => start(async () => setResult(await runImport(rows)))}
              >
                {busy ? "Saving…" : `Save ${summary.newProducts + summary.updatedProducts} products`}
              </button>
            )}
            {summary.done && (
              <Link href="/admin/products?show=hidden" className={solid}>See products</Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
