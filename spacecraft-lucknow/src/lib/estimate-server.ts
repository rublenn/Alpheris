import "server-only";
import { adminDb } from "@/lib/supabase";
import {
  DEFAULT_CONFIG,
  withHardwareLists,
  priceLine,
  priceMaterials,
  totalsOf,
  type EstimateConfig,
  type EstimateTotals,
  type LineInput,
  type PricedLine,
  type PricedMaterial,
} from "@/lib/estimate";

/**
 * Storage for the interior cost calculator.
 * Rates live in site_settings ("estimate-config"); each estimate is one private JSON file
 * in the private "estimates" bucket; uploaded layouts go to the private "floor-plans" bucket.
 */

export const CONFIG_KEY = "estimate-config";
/** Uploaded layouts (images / PDFs). */
export const BUCKET = "floor-plans";
/** Saved estimates (private JSON files). */
const EST_BUCKET = "estimates";
export const REF_RE = /^PE\d{6}-[A-Z0-9]{5}$/;

export async function getEstimateConfig(): Promise<EstimateConfig> {
  const { data } = await adminDb().from("site_settings").select("value").eq("key", CONFIG_KEY).maybeSingle();
  if (!data?.value) return DEFAULT_CONFIG;
  try {
    const saved = JSON.parse(data.value) as EstimateConfig;
    if (Array.isArray(saved.materials) && Array.isArray(saved.items) && Number.isFinite(saved.marginPct)) return withHardwareLists(saved);
  } catch {}
  return DEFAULT_CONFIG;
}

/** Live PlyMall prices (sale price if set) of the linked product sizes. */
async function sitePrices(ids: string[]) {
  const map = new Map<string, { price: number; name: string }>();
  if (!ids.length) return map;
  const { data } = await adminDb()
    .from("variants")
    .select("id, label, price_paise, sale_price_paise, is_active, product:products(name, is_active)")
    .in("id", ids);
  for (const v of data ?? []) {
    const product = v.product as unknown as { name: string; is_active: boolean } | null;
    const paise = v.sale_price_paise || v.price_paise;
    if (!v.is_active || !product?.is_active || !paise) continue;
    map.set(v.id, { price: paise / 100, name: `${product.name} · ${v.label}` });
  }
  return map;
}

export async function loadPricing(): Promise<{ cfg: EstimateConfig; mats: Map<string, PricedMaterial>; hw: Map<string, { price: number; name: string }> }> {
  const cfg = await getEstimateConfig();
  const ids = [...cfg.materials.map((m) => m.variantId), ...cfg.items.flatMap((t) => (t.hardwareList ?? []).map((h) => h.variantId))].filter((x): x is string => !!x);
  const prices = await sitePrices([...new Set(ids)]);
  return { cfg, mats: priceMaterials(cfg.materials, prices), hw: prices };
}

// ───────────── saved estimates ─────────────

export type Customer = { name: string; phone: string; address: string; locality: string; pincode: string; city?: string | null };

export type SavedEstimate = {
  ref: string;
  /** Secret part of the customer's link. */
  token: string;
  createdAt: string;
  updatedAt: string;
  source: "website" | "admin";
  /** Layout uploaded but customer details not given yet. */
  draft?: boolean;
  customer: Customer;
  lines: PricedLine[];
  totals: EstimateTotals;
  marginPct: number;
  layoutPath?: string | null;
  layoutName?: string | null;
  /** What the layout reader found, for the team. */
  layoutNote?: string | null;
  notes?: string;
};

const pathOf = (ref: string) => `${ref}.json`;

export function newRef() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString(); // India date
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => chars[b % chars.length]).join("");
  return `PE${d.slice(2, 4)}${d.slice(5, 7)}${d.slice(8, 10)}-${rand}`;
}

export function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function readEstimate(ref: string): Promise<SavedEstimate | null> {
  if (!REF_RE.test(ref)) return null;
  const { data } = await adminDb().storage.from(EST_BUCKET).download(pathOf(ref));
  if (!data) return null;
  try {
    return JSON.parse(await data.text()) as SavedEstimate;
  } catch {
    return null;
  }
}

export async function writeEstimate(e: SavedEstimate) {
  const body = new Blob([JSON.stringify(e)], { type: "application/json" });
  const { error } = await adminDb().storage.from(EST_BUCKET).upload(pathOf(e.ref), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

export async function deleteEstimateFile(ref: string) {
  if (REF_RE.test(ref)) await adminDb().storage.from(EST_BUCKET).remove([pathOf(ref)]);
}

/** Newest estimates first (reads each file; fine for the volume a shop gets). */
export async function listEstimates(limit = 60): Promise<SavedEstimate[]> {
  const { data } = await adminDb().storage.from(EST_BUCKET).list("", { limit, sortBy: { column: "created_at", order: "desc" } });
  const refs = (data ?? []).map((f) => f.name.replace(/\.json$/, "")).filter((r) => REF_RE.test(r));
  const all = await Promise.all(refs.map(readEstimate));
  return all.filter((e): e is SavedEstimate => !!e && !e.draft).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Prices the lines with the current rates (never trusts prices from the browser). */
export async function priceLines(inputs: LineInput[]) {
  const { cfg, mats, hw } = await loadPricing();
  const lines = inputs
    .slice(0, 40)
    .map((l) => priceLine(cfg, mats, l, hw))
    .filter((l): l is PricedLine => !!l);
  return { lines, totals: totalsOf(lines), marginPct: cfg.marginPct };
}

export async function layoutUrl(path: string | null | undefined) {
  if (!path) return null;
  const { data } = await adminDb().storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
