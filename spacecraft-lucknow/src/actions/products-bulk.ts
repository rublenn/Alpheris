"use server";

import { refresh, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb, PRODUCT_IMAGE_BUCKET } from "@/lib/supabase";
import { CATALOG_TAG } from "@/lib/shop";
import { MAX_SHEET_ROWS, optionLabel, type SheetRow } from "@/lib/product-sheet";

/**
 * Bulk work on products: the Excel upload (check first, then save), the
 * Excel download of existing products, and actions on many selected products.
 */

type Db = ReturnType<typeof adminDb>;
type Named = { id: string; name: string; slug: string };
type Sub = Named & { category_id: string };

const norm = (s: string | undefined | null) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "item"
  );
}

/** A slug not yet in `taken` (adds -2, -3 … when needed), and marks it as taken. */
function freeSlug(base: string, taken: Set<string>) {
  let slug = slugify(base);
  for (let n = 2; taken.has(slug); n++) slug = `${slugify(base).slice(0, 74)}-${n}`;
  taken.add(slug);
  return slug;
}

/** Reads every row of a query, 1000 at a time (Supabase returns at most 1000 per request). */
async function all<T>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

function chunks<T>(list: T[], size = 500) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function paise(input: string | undefined): number | null | "bad" {
  const t = (input ?? "").replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return "bad";
  const n = Math.round(Number(t) * 100);
  return n >= 100 ? n : "bad";
}

function yesNo(input: string | undefined): boolean | undefined {
  const t = norm(input);
  if (!t) return undefined;
  if (["yes", "y", "true", "1", "haan", "ha", "show", "visible", "active"].includes(t)) return true;
  if (["no", "n", "false", "0", "nahi", "hide", "hidden", "inactive"].includes(t)) return false;
  return undefined;
}

// ───────────── Excel upload ─────────────

const VARIANT_COLS = "id, product_id, sku, label, thickness, dimensions, finish, colour, price_paise, sale_price_paise";
type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  label: string;
  thickness: string | null;
  dimensions: string | null;
  finish: string | null;
  colour: string | null;
  price_paise: number | null;
  sale_price_paise: number | null;
};
const PRODUCT_COLS = "id, name, slug, category_id, subcategory_id, brand_id, description, price_unit, gst_rate, hsn_code, is_active";
type ProductRow = {
  id: string;
  name: string;
  slug: string;
  category_id: string;
  subcategory_id: string | null;
  brand_id: string | null;
  description: string;
  price_unit: string | null;
  gst_rate: number;
  hsn_code: string | null;
  is_active: boolean;
};

type PlannedVariant = {
  row: number;
  id?: string;
  label: string;
  sku?: string;
  thickness?: string;
  dimensions?: string;
  finish?: string;
  colour?: string;
  price?: number | null;
  sale?: number | null;
};

type PlannedProduct = {
  id?: string;
  name: string;
  categoryId: string;
  subcategory?: string;
  brand?: string;
  description?: string;
  unit?: string;
  gst?: number;
  hsn?: string;
  show?: boolean;
  variants: PlannedVariant[];
};

export type ImportSummary = {
  ok: boolean;
  rows: number;
  newProducts: number;
  updatedProducts: number;
  newOptions: number;
  updatedOptions: number;
  newSubcategories: string[];
  newBrands: string[];
  errors: { row: number; message: string }[];
  sample: { name: string; category: string; options: number; isNew: boolean }[];
  done?: string;
};

async function plan(db: Db, rows: SheetRow[]) {
  const [cats, subs, brands] = await Promise.all([
    all<Named>((a, b) => db.from("categories").select("id, name, slug").range(a, b)),
    all<Sub>((a, b) => db.from("subcategories").select("id, name, slug, category_id").range(a, b)),
    all<Named>((a, b) => db.from("brands").select("id, name, slug").range(a, b)),
  ]);
  const skus = [...new Set(rows.map((r) => r.sku?.toUpperCase().trim()).filter(Boolean) as string[])];
  const names = [...new Set(rows.map((r) => r.name?.trim()).filter(Boolean) as string[])];

  // Existing options with the SKUs in the sheet, and existing products with the same names.
  const bySku = new Map<string, VariantRow>();
  for (const part of chunks(skus, 200)) {
    const { data, error } = await db.from("variants").select(VARIANT_COLS).in("sku", part);
    if (error) throw new Error(error.message);
    for (const v of data ?? []) bySku.set(v.sku.toUpperCase(), v);
  }
  const products = new Map<string, ProductRow>();
  for (const part of chunks(names, 100)) {
    const { data, error } = await db.from("products").select(PRODUCT_COLS).in("name", part);
    if (error) throw new Error(error.message);
    for (const p of data ?? []) products.set(p.id, p);
  }
  const skuProducts = [...new Set([...bySku.values()].map((v) => v.product_id))].filter((id) => !products.has(id));
  for (const part of chunks(skuProducts, 200)) {
    const { data } = await db.from("products").select(PRODUCT_COLS).in("id", part);
    for (const p of data ?? []) products.set(p.id, p);
  }
  const byName = new Map<string, ProductRow>();
  for (const p of products.values()) {
    const k = `${p.category_id}|${norm(p.name)}`;
    if (!byName.has(k)) byName.set(k, p);
  }
  const variantsOf = new Map<string, VariantRow[]>();
  const variantById = new Map<string, VariantRow>([...bySku.values()].map((v) => [v.id, v]));
  const known = [...products.keys()];
  for (const part of chunks(known, 200)) {
    const { data } = await db.from("variants").select(VARIANT_COLS).in("product_id", part);
    for (const v of data ?? []) {
      variantsOf.set(v.product_id, [...(variantsOf.get(v.product_id) ?? []), v]);
      variantById.set(v.id, v);
    }
  }

  const catOf = (name: string) => cats.find((c) => norm(c.name) === norm(name) || c.slug === slugify(name));
  const errors: ImportSummary["errors"] = [];
  const planned = new Map<string, PlannedProduct>();
  const seenSku = new Set<string>();
  const newSubs = new Map<string, { categoryId: string; name: string }>();
  const newBrands = new Map<string, string>();

  for (const r of rows) {
    const problems: string[] = [];
    const name = (r.name ?? "").trim().slice(0, 200);
    if (!name) problems.push("Product name is empty.");
    const cat = r.category ? catOf(r.category) : undefined;
    if (!r.category) problems.push("Category is empty.");
    else if (!cat) problems.push(`Category “${r.category}” does not exist. Use one of: ${cats.map((c) => c.name).join(", ")}.`);
    const price = paise(r.price);
    const sale = paise(r.sale);
    if (price === "bad") problems.push(`Rate “${r.price}” is not a valid amount.`);
    if (sale === "bad") problems.push(`Sale rate “${r.sale}” is not a valid amount.`);
    if (typeof sale === "number" && (typeof price !== "number" || sale >= price)) problems.push("Sale rate must be lower than the rate.");
    const gst = r.gst ? Number(r.gst.replace("%", "")) : undefined;
    if (gst !== undefined && (!Number.isFinite(gst) || gst < 0 || gst > 40)) problems.push(`GST “${r.gst}” must be a number from 0 to 40.`);
    const hsn = r.hsn?.replace(/\s/g, "");
    if (hsn && !/^\d{4,8}$/.test(hsn)) problems.push(`HSN code “${r.hsn}” must be 4 to 8 digits.`);
    if (r.show && yesNo(r.show) === undefined) problems.push(`“Show on website” must be Yes or No, not “${r.show}”.`);
    const sku = r.sku?.toUpperCase().trim();
    if (sku && !/^[A-Z0-9][A-Z0-9._/-]{0,59}$/.test(sku)) problems.push(`SKU “${r.sku}” may only use letters, numbers, - . _ /`);
    else if (sku && seenSku.has(sku)) problems.push(`SKU ${sku} appears twice in the sheet.`);
    if (sku) seenSku.add(sku);
    if (problems.length || !cat || price === "bad" || sale === "bad") {
      errors.push({ row: r.row, message: problems.join(" ") });
      continue;
    }

    const existingVariant = sku ? bySku.get(sku) : undefined;
    const existing = existingVariant ? products.get(existingVariant.product_id) : byName.get(`${cat.id}|${norm(name)}`);
    const key = existing ? `p:${existing.id}` : `n:${cat.id}|${norm(name)}`;
    let p = planned.get(key);
    if (!p) {
      p = { id: existing?.id, name, categoryId: cat.id, variants: [] };
      planned.set(key, p);
    }
    p.categoryId = cat.id;
    p.subcategory ||= r.subcategory?.trim();
    p.brand ||= r.brand?.trim();
    p.description ||= r.description;
    p.unit ||= r.unit?.trim().slice(0, 40);
    p.gst ??= gst;
    p.hsn ||= hsn;
    p.show ??= yesNo(r.show);

    const label = optionLabel(r);
    const sameLabel = (v: { label: string }) => norm(v.label) === norm(label);
    if (p.variants.some(sameLabel) && !sku) { errors.push({ row: r.row, message: `Option “${label}” of “${name}” appears twice. Give each row a different size, thickness or option name.` }); continue; }
    const match = existingVariant ?? (p.id ? (variantsOf.get(p.id) ?? []).find(sameLabel) : undefined);
    p.variants.push({
      row: r.row,
      id: match?.id,
      label,
      sku: sku || undefined,
      thickness: r.thickness?.slice(0, 40),
      dimensions: r.size,
      finish: r.finish,
      colour: r.colour,
      price,
      sale,
    });

    if (p.subcategory && !subs.some((s) => s.category_id === cat.id && norm(s.name) === norm(p.subcategory)))
      newSubs.set(`${cat.id}|${norm(p.subcategory)}`, { categoryId: cat.id, name: p.subcategory });
    if (p.brand && !brands.some((b) => norm(b.name) === norm(p.brand))) newBrands.set(norm(p.brand), p.brand);
  }

  const list = [...planned.values()];
  const summary: ImportSummary = {
    ok: errors.length === 0 && list.length > 0,
    rows: rows.length,
    newProducts: list.filter((p) => !p.id).length,
    updatedProducts: list.filter((p) => p.id).length,
    newOptions: list.reduce((n, p) => n + p.variants.filter((v) => !v.id).length, 0),
    updatedOptions: list.reduce((n, p) => n + p.variants.filter((v) => v.id).length, 0),
    newSubcategories: [...newSubs.values()].map((s) => `${cats.find((c) => c.id === s.categoryId)?.name} › ${s.name}`),
    newBrands: [...newBrands.values()],
    errors: errors.slice(0, 200),
    sample: list.slice(0, 15).map((p) => ({
      name: p.name,
      category: cats.find((c) => c.id === p.categoryId)?.name ?? "",
      options: p.variants.length,
      isNew: !p.id,
    })),
  };
  return { summary, list, subs, brands, newSubs, newBrands, products, variantById };
}

function checkRows(rows: unknown): SheetRow[] {
  if (!Array.isArray(rows)) throw new Error("Could not read the sheet.");
  if (rows.length > MAX_SHEET_ROWS) throw new Error(`The sheet has ${rows.length} rows. Upload at most ${MAX_SHEET_ROWS} at a time.`);
  return rows as SheetRow[];
}

/** Step 1: check the sheet and say what will happen. Saves nothing. */
export async function previewImport(rows: SheetRow[]): Promise<ImportSummary | { error: string }> {
  await requireAdmin();
  try {
    return (await plan(adminDb(), checkRows(rows))).summary;
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Step 2: save the sheet (only when it has no errors). */
export async function runImport(rows: SheetRow[]): Promise<ImportSummary | { error: string }> {
  await requireAdmin();
  const db = adminDb();
  try {
    const { summary, list, subs, brands, newSubs, newBrands, products, variantById } = await plan(db, checkRows(rows));
    if (!summary.ok) return summary;

    // 1. New brands and subcategories.
    if (newBrands.size) {
      const taken = new Set(brands.map((b) => b.slug));
      const { data, error } = await db
        .from("brands")
        .insert([...newBrands.values()].map((name) => ({ name, slug: freeSlug(name, taken), is_active: true })))
        .select("id, name, slug");
      if (error) throw new Error(`Brands: ${error.message}`);
      brands.push(...(data ?? []));
    }
    if (newSubs.size) {
      const taken = new Set(subs.map((s) => `${s.category_id}|${s.slug}`));
      const rowsToAdd = [...newSubs.values()].map((s) => {
        let slug = slugify(s.name);
        for (let n = 2; taken.has(`${s.categoryId}|${slug}`); n++) slug = `${slugify(s.name)}-${n}`;
        taken.add(`${s.categoryId}|${slug}`);
        return { category_id: s.categoryId, name: s.name, slug, sort_order: 100 };
      });
      const { data, error } = await db.from("subcategories").insert(rowsToAdd).select("id, name, slug, category_id");
      if (error) throw new Error(`Subcategories: ${error.message}`);
      subs.push(...(data ?? []));
    }
    const subId = (p: PlannedProduct) =>
      p.subcategory ? subs.find((s) => s.category_id === p.categoryId && norm(s.name) === norm(p.subcategory))?.id ?? null : undefined;
    const brandId = (p: PlannedProduct) => (p.brand ? brands.find((b) => norm(b.name) === norm(p.brand))?.id ?? null : undefined);

    // 2. New products.
    const fresh = list.filter((p) => !p.id);
    if (fresh.length) {
      const taken = new Set((await all<{ slug: string }>((a, b) => db.from("products").select("slug").range(a, b))).map((p) => p.slug));
      for (const part of chunks(fresh)) {
        const { data, error } = await db
          .from("products")
          .insert(
            part.map((p) => ({
              name: p.name,
              slug: freeSlug(p.name, taken),
              category_id: p.categoryId,
              subcategory_id: subId(p) ?? null,
              brand_id: brandId(p) ?? null,
              description: p.description ?? "",
              price_unit: p.unit || null,
              gst_rate: p.gst ?? 18,
              hsn_code: p.hsn || null,
              is_active: p.show ?? false,
            })),
          )
          .select("id");
        if (error) throw new Error(`Products: ${error.message}`);
        (data ?? []).forEach((d, i) => (part[i].id = d.id));
      }
    }

    // 3. Existing products: only the filled-in cells change.
    const old = list.filter((p) => products.has(p.id ?? ""));
    for (const part of chunks(old)) {
      const { error } = await db.from("products").upsert(
        part.map((p) => {
          const was = products.get(p.id!)!;
          const sub = subId(p);
          const brand = brandId(p);
          return {
            ...was,
            name: p.name,
            category_id: p.categoryId,
            subcategory_id: sub !== undefined ? sub : was.category_id === p.categoryId ? was.subcategory_id : null,
            brand_id: brand !== undefined ? brand : was.brand_id,
            description: p.description || was.description,
            price_unit: p.unit || was.price_unit,
            gst_rate: p.gst ?? was.gst_rate,
            hsn_code: p.hsn || was.hsn_code,
            is_active: p.show ?? was.is_active,
          };
        }),
      );
      if (error) throw new Error(`Products: ${error.message}`);
    }

    // 4. Options. New ones get an automatic SKU when none is given.
    const details = (v: PlannedVariant) => ({
      label: v.label,
      ...(v.thickness ? { thickness: v.thickness } : {}),
      ...(v.dimensions ? { dimensions: v.dimensions } : {}),
      ...(v.finish ? { finish: v.finish } : {}),
      ...(v.colour ? { colour: v.colour } : {}),
    });
    const inserts = list.flatMap((p) =>
      p.variants
        .filter((v) => !v.id)
        .map((v, i) => ({
          product_id: p.id!,
          sku: v.sku ?? `SC-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
          ...details(v),
          price_paise: v.price ?? null,
          sale_price_paise: v.sale ?? null,
          sort_order: i,
          is_active: true,
        })),
    );
    for (const part of chunks(inserts)) {
      const { error } = await db.from("variants").insert(part);
      if (error) throw new Error(`Options: ${error.message.includes("sku") ? "an SKU in the sheet is already used by another product" : error.message}`);
    }
    // Existing options: cells left empty keep their current value.
    const updates = list.flatMap((p) =>
      p.variants
        .filter((v) => v.id && variantById.has(v.id))
        .map((v) => {
          const was = variantById.get(v.id!)!;
          return {
            ...was,
            product_id: p.id!,
            sku: v.sku ?? was.sku,
            label: v.label,
            thickness: v.thickness || was.thickness,
            dimensions: v.dimensions || was.dimensions,
            finish: v.finish || was.finish,
            colour: v.colour || was.colour,
            ...(v.price != null ? { price_paise: v.price, sale_price_paise: v.sale ?? null } : {}),
          };
        }),
    );
    for (const part of chunks(updates)) {
      const { error } = await db.from("variants").upsert(part);
      if (error) throw new Error(`Options: ${error.message}`);
    }

    updateTag(CATALOG_TAG);
    return {
      ...summary,
      done: `Saved: ${summary.newProducts} new product${summary.newProducts === 1 ? "" : "s"}, ${summary.updatedProducts} updated, ${summary.newOptions + summary.updatedOptions} option${summary.newOptions + summary.updatedOptions === 1 ? "" : "s"}.`,
    };
  } catch (e) {
    return { error: `Upload stopped: ${(e as Error).message}. Rows before this point may already be saved; uploading the same sheet again is safe.` };
  }
}

// ───────────── filters shared by the list, the download and bulk actions ─────────────

export type ProductFilter = { q?: string; category?: string; sub?: string; brand?: string; show?: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilter<Q extends { ilike: any; eq: any; is: any }>(query: Q, f: ProductFilter): Q {
  let q = query;
  if (f.q) q = q.ilike("name", `%${f.q.replace(/[%_,()]/g, " ")}%`);
  if (f.category) q = q.eq("category_id", f.category);
  if (f.category && f.sub === "none") q = q.is("subcategory_id", null);
  else if (f.category && f.sub) q = q.eq("subcategory_id", f.sub);
  if (f.brand === "none") q = q.is("brand_id", null);
  else if (f.brand) q = q.eq("brand_id", f.brand);
  if (f.show === "hidden") q = q.eq("is_active", false);
  if (f.show === "visible") q = q.eq("is_active", true);
  return q;
}

/** Products (as sheet rows, one per option) for the Excel download. */
export async function exportProducts(filter: ProductFilter): Promise<SheetRow[] | { error: string }> {
  await requireAdmin();
  const db = adminDb();
  type Row = {
    name: string;
    description: string;
    price_unit: string | null;
    gst_rate: number;
    hsn_code: string | null;
    is_active: boolean;
    category: { name: string } | null;
    subcategory: { name: string } | null;
    brand: { name: string } | null;
    variants: { sku: string; label: string; thickness: string | null; dimensions: string | null; finish: string | null; colour: string | null; price_paise: number | null; sale_price_paise: number | null; sort_order: number }[];
  };
  try {
    const list = await all<Row>((a, b) =>
      applyFilter(
        db
          .from("products")
          .select(
            "name, description, price_unit, gst_rate, hsn_code, is_active, category:categories(name), subcategory:subcategories(name), brand:brands(name), variants(sku, label, thickness, dimensions, finish, colour, price_paise, sale_price_paise, sort_order)",
          )
          .order("created_at", { ascending: false })
          .order("id"),
        filter,
      ).range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>,
    );
    const rupees = (p: number | null) => (p == null ? "" : String(p / 100));
    let n = 1;
    return list.flatMap((p) =>
      [...p.variants]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((v) => ({
          row: ++n,
          name: p.name,
          category: p.category?.name ?? "",
          subcategory: p.subcategory?.name ?? "",
          brand: p.brand?.name ?? "",
          option: v.label,
          thickness: v.thickness ?? "",
          size: v.dimensions ?? "",
          finish: v.finish ?? "",
          colour: v.colour ?? "",
          price: rupees(v.price_paise),
          sale: rupees(v.sale_price_paise),
          unit: p.price_unit ?? "",
          sku: v.sku,
          gst: String(p.gst_rate),
          hsn: p.hsn_code ?? "",
          description: p.description,
          show: p.is_active ? "Yes" : "No",
        })),
    );
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Names for the "Lists" sheet of the blank template. */
export async function sheetLists() {
  await requireAdmin();
  const db = adminDb();
  const [{ data: cats }, { data: brands }] = await Promise.all([
    db.from("categories").select("name, sort_order, subcategories(name, sort_order)").order("sort_order").order("name"),
    db.from("brands").select("name").order("name"),
  ]);
  return {
    categories: (cats ?? []).map((c) => ({
      name: c.name as string,
      subs: [...((c.subcategories as { name: string; sort_order: number }[]) ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((s) => s.name),
    })),
    brands: (brands ?? []).map((b) => b.name as string),
  };
}

// ───────────── actions on many selected products ─────────────

export type BulkRequest =
  | { kind: "show" | "hide" | "delete" }
  | { kind: "move"; category: string; sub: string }
  | { kind: "brand"; brand: string }
  | { kind: "price"; mode: "percent" | "rupees"; direction: "up" | "down"; amount: number };

export async function bulkProducts(
  target: { ids: string[] } | { filter: ProductFilter },
  req: BulkRequest,
): Promise<{ ok?: string; error?: string }> {
  await requireAdmin();
  const db = adminDb();
  try {
    const ids =
      "ids" in target
        ? target.ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id))
        : (await all<{ id: string }>((a, b) =>
            applyFilter(db.from("products").select("id").order("id"), target.filter).range(a, b) as unknown as PromiseLike<{
              data: { id: string }[] | null;
              error: { message: string } | null;
            }>,
          )).map((p) => p.id);
    if (!ids.length) return { error: "No products selected." };
    const count = `${ids.length} product${ids.length === 1 ? "" : "s"}`;
    const update = async (row: Record<string, unknown>) => {
      for (const part of chunks(ids, 200)) {
        const { error } = await db.from("products").update(row).in("id", part);
        if (error) throw new Error(error.message);
      }
    };

    let ok = "";
    if (req.kind === "show" || req.kind === "hide") {
      await update({ is_active: req.kind === "show" });
      ok = `${count} ${req.kind === "show" ? "now visible" : "hidden"}.`;
    } else if (req.kind === "move") {
      const { data: cat } = await db.from("categories").select("id, name").eq("id", req.category).maybeSingle();
      if (!cat) return { error: "Choose a category." };
      let sub: string | null = null;
      if (req.sub) {
        const { data } = await db.from("subcategories").select("id").eq("id", req.sub).eq("category_id", cat.id).maybeSingle();
        sub = data?.id ?? null;
      }
      await update({ category_id: cat.id, subcategory_id: sub });
      ok = `${count} moved to ${cat.name}.`;
    } else if (req.kind === "brand") {
      if (req.brand && req.brand !== "none") {
        const { data } = await db.from("brands").select("id").eq("id", req.brand).maybeSingle();
        if (!data) return { error: "Choose a brand." };
      }
      await update({ brand_id: req.brand && req.brand !== "none" ? req.brand : null });
      ok = `Brand changed on ${count}.`;
    } else if (req.kind === "price") {
      const amount = Number(req.amount);
      if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter an amount more than 0." };
      if (req.mode === "percent" && amount > 90) return { error: "Percent must be 90 or less." };
      const sign = req.direction === "up" ? 1 : -1;
      const change = (p: number) =>
        Math.round((req.mode === "percent" ? p * (1 + (sign * amount) / 100) : p + sign * amount * 100) / 100) * 100;
      const variants: { id: string; product_id: string; sku: string; label: string; price_paise: number | null; sale_price_paise: number | null }[] = [];
      for (const part of chunks(ids, 200)) {
        const { data, error } = await db.from("variants").select("id, product_id, sku, label, price_paise, sale_price_paise").in("product_id", part).not("price_paise", "is", null);
        if (error) throw new Error(error.message);
        variants.push(...(data ?? []));
      }
      const rows = variants.map((v) => {
        const price = change(v.price_paise!);
        let sale = v.sale_price_paise == null ? null : change(v.sale_price_paise);
        if (sale != null && sale >= price) sale = null;
        return { ...v, price_paise: price, sale_price_paise: sale };
      });
      if (rows.some((r) => r.price_paise < 100)) return { error: "Some prices would go below ₹1. Use a smaller amount." };
      for (const part of chunks(rows)) {
        const { error } = await db.from("variants").upsert(part);
        if (error) throw new Error(error.message);
      }
      ok = rows.length ? `New prices on ${rows.length} option${rows.length === 1 ? "" : "s"} of ${count}. Prices are rounded to whole rupees.` : "None of these products has a price yet.";
    } else if (req.kind === "delete") {
      const paths: string[] = [];
      for (const part of chunks(ids, 200)) {
        const [{ data: imgs }, { data: vars }] = await Promise.all([
          db.from("product_images").select("storage_path").in("product_id", part),
          db.from("variants").select("image_path, thumb_path").in("product_id", part),
        ]);
        paths.push(...((imgs ?? []).map((i) => i.storage_path) as string[]));
        for (const v of vars ?? []) paths.push(v.image_path, v.thumb_path);
        const { error } = await db.from("products").delete().in("id", part);
        if (error) throw new Error(error.message);
      }
      const files = paths.filter(Boolean);
      for (const part of chunks(files, 500)) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove(part);
      ok = `${count} deleted.`;
    }
    updateTag(CATALOG_TAG);
    refresh();
    return { ok };
  } catch (e) {
    return { error: `Could not finish: ${(e as Error).message}` };
  }
}
