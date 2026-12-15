/**
 * The Excel sheet format for uploading products in bulk.
 * One row = one option (size / thickness / finish) of a product.
 * Rows with the same product name and category become one product.
 * Shared by the browser (reading and writing the file) and the server (saving).
 */

export const SHEET_COLUMNS = [
  { key: "name", title: "Product name", width: 34, note: "Required. Rows with the same name and category become one product." },
  { key: "category", title: "Category", width: 26, note: "Required. Must match a category name in the admin panel." },
  { key: "subcategory", title: "Subcategory", width: 24, note: "Optional. A new one is created if it does not exist." },
  { key: "brand", title: "Brand", width: 18, note: "Optional. A new brand is created if it does not exist." },
  { key: "option", title: "Option name", width: 26, note: "Optional. Left empty, it is made from thickness, size, finish and colour." },
  { key: "thickness", title: "Thickness", width: 12, note: "Optional, e.g. 18mm." },
  { key: "size", title: "Size", width: 14, note: "Optional, e.g. 8x4 ft." },
  { key: "finish", title: "Finish", width: 14, note: "Optional." },
  { key: "colour", title: "Colour", width: 14, note: "Optional." },
  { key: "price", title: "Rate (₹)", width: 12, note: "Optional. Empty = price on request." },
  { key: "sale", title: "Sale rate (₹)", width: 14, note: "Optional. Must be lower than the rate." },
  { key: "unit", title: "Price unit", width: 14, note: "Optional, e.g. per sheet, per piece, per sq ft." },
  { key: "sku", title: "SKU", width: 16, note: "Optional. Leave empty for new options. Keep it to update an existing option." },
  { key: "gst", title: "GST %", width: 8, note: "Optional. Default 18." },
  { key: "hsn", title: "HSN code", width: 12, note: "Optional. 4 to 8 digits." },
  { key: "description", title: "Description", width: 40, note: "Optional." },
  { key: "show", title: "Show on website", width: 16, note: "Yes or No. New products are hidden unless Yes." },
] as const;

export type SheetKey = (typeof SHEET_COLUMNS)[number]["key"];
/** One sheet row as text, plus its row number in the file (for error messages). */
export type SheetRow = Partial<Record<SheetKey, string>> & { row: number };

/** The most rows one upload may have. */
export const MAX_SHEET_ROWS = 5000;

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9%₹]+/g, "");

/** Header cell text → column key ("Rate (₹)", "rate", "RATE" all work). */
const ALIASES: Record<string, SheetKey> = {
  ...Object.fromEntries(SHEET_COLUMNS.map((c) => [clean(c.title), c.key])),
  ...Object.fromEntries(SHEET_COLUMNS.map((c) => [clean(c.key), c.key])),
  productname: "name",
  product: "name",
  name: "name",
  subcategory: "subcategory",
  rate: "price",
  price: "price",
  mrp: "price",
  salerate: "sale",
  saleprice: "sale",
  dimensions: "size",
  color: "colour",
  unit: "unit",
  gst: "gst",
  hsn: "hsn",
  show: "show",
  visible: "show",
  option: "option",
  variant: "option",
};

export function headerKey(cell: unknown): SheetKey | null {
  const text = clean(String(cell ?? "").replace("*", ""));
  return ALIASES[text] ?? ALIASES[text.replace(/₹|%/g, "")] ?? null;
}

/** Turns the cells of a sheet (first row = headers) into rows. Empty rows are skipped. */
export function rowsFromCells(cells: unknown[][]): { rows: SheetRow[]; error?: string } {
  const headerAt = cells.findIndex((r) => r.some((c) => headerKey(c) === "name"));
  if (headerAt < 0) return { rows: [], error: "Could not find the header row. The first row must have the column names, including “Product name”." };
  const keys = cells[headerAt].map(headerKey);
  if (!keys.includes("category")) return { rows: [], error: "The sheet needs a “Category” column." };
  const rows: SheetRow[] = [];
  cells.slice(headerAt + 1).forEach((r, i) => {
    const row: SheetRow = { row: headerAt + i + 2 };
    let any = false;
    keys.forEach((k, j) => {
      if (!k) return;
      const v = r[j];
      if (v == null) return;
      const text = (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim();
      if (text) {
        row[k] = text.slice(0, 2000);
        any = true;
      }
    });
    if (any) rows.push(row);
  });
  return { rows };
}

/** "18mm · 8x4 ft · Matt" from the option details, or the typed option name. */
export function optionLabel(r: SheetRow) {
  return (r.option || [r.thickness, r.size, r.finish, r.colour].filter(Boolean).join(" · ") || "Standard").slice(0, 200);
}
