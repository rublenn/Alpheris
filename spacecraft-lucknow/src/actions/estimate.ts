"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { lookupPincode } from "@/lib/pincode";
import { publicRates, type EstimateConfig, type ItemType, type LineInput, type Material, type PublicRates } from "@/lib/estimate";
import {
  BUCKET,
  CONFIG_KEY,
  deleteEstimateFile,
  loadPricing,
  newRef,
  newToken,
  priceLines,
  readEstimate,
  writeEstimate,
  type SavedEstimate,
} from "@/lib/estimate-server";
import { layoutReaderOn, readLayout, type LayoutItem } from "@/lib/layout-reader";
import type { FormState } from "@/actions/admin";

/**
 * Interior cost calculator.
 * 1. startEstimate: the customer gives name, mobile and address; only then are the rates sent.
 * 2. uploadLayout / readUploadedLayout (optional): layout or floor plan, sizes read from it when possible.
 * 3. saveEstimate: the lines are priced on the server and saved; the customer gets a link to the estimate.
 */

const PLAN_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MAX_PLAN_BYTES = 10 * 1024 * 1024;

function looksReal(v: string, min: number) {
  const t = v.toLowerCase().replace(/\s+/g, " ").trim();
  if (t.length < min || !/[a-z]/.test(t)) return false;
  if (/^(.)\1+$/.test(t.replace(/[^a-z0-9]/g, ""))) return false;
  return !/^(test|testing|asdf+|qwerty|abc|xyz|na|n\/a|none|nil|address|home|house)$/.test(t);
}

async function ownEstimate(ref: string, token: string) {
  const e = await readEstimate(String(ref ?? ""));
  return e && token && e.token === String(token) ? e : null;
}

export type StartInput = { name: string; phone: string; address: string; locality: string; pincode: string };
export type StartResult = { ref: string; token: string; rates: PublicRates; layoutReader: boolean } | { error: string };

async function start(input: StartInput, source: SavedEstimate["source"]): Promise<StartResult> {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const phone = String(input.phone ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  const address = String(input.address ?? "").trim().replace(/\s+/g, " ").slice(0, 160);
  const locality = String(input.locality ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (name.length < 2 || name.length > 80 || !/[a-z]/i.test(name)) return { error: "Please enter your name." };
  if (!/^[6-9]\d{9}$/.test(phone)) return { error: "Please enter a valid 10-digit mobile number." };
  if (!looksReal(address, 5)) return { error: "Please enter the house / flat number and building or street." };
  if (!looksReal(locality, 3)) return { error: "Please enter the area or locality, for example Gomti Nagar." };
  const pin = await lookupPincode(String(input.pincode ?? ""));
  if (pin.status === "missing") return { error: "Please check the 6-digit PIN code: this one does not exist." };

  const { cfg, mats } = await loadPricing();
  const now = new Date().toISOString();
  const est: SavedEstimate = {
    ref: newRef(),
    token: newToken(),
    createdAt: now,
    updatedAt: now,
    source,
    customer: { name, phone, address, locality, pincode: pin.pin, city: pin.status === "found" ? `${pin.district}, ${pin.state}` : null },
    lines: [],
    totals: { material: 0, hardware: 0, carpenter: 0, cost: 0, margin: 0, price: 0 },
    marginPct: cfg.marginPct,
  };
  try {
    await writeEstimate(est);
  } catch {
    return { error: "Sorry, something went wrong. Please call or WhatsApp us." };
  }
  return { ref: est.ref, token: est.token, rates: publicRates(cfg, mats), layoutReader: layoutReaderOn() };
}

export async function startEstimate(input: StartInput) {
  return start(input, "website");
}

export async function adminStartEstimate(input: StartInput) {
  await requireAdmin();
  return start(input, "admin");
}

/** One-time link to upload the layout straight to private storage. */
export async function uploadLayout(ref: string, token: string, contentType: string, size: number) {
  const e = await ownEstimate(ref, token);
  if (!e) return { error: "Please fill in your details again." };
  const ext = PLAN_TYPES[contentType];
  if (!ext) return { error: "Please upload the layout as a JPG, PNG or PDF." };
  if (!(size > 0) || size > MAX_PLAN_BYTES) return { error: "The layout must be 10 MB or smaller." };
  const path = `estimate-layouts/${e.ref}-${Date.now()}.${ext}`;
  const { data, error } = await adminDb().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "The upload could not start. Please try again." };
  return { signedUrl: data.signedUrl, path };
}

/** Links the uploaded layout to the estimate and reads the sizes from it when the reader is on. */
export async function readUploadedLayout(ref: string, token: string, path: string, fileName: string): Promise<{ found: LayoutItem[]; note: string } | { error: string }> {
  const e = await ownEstimate(ref, token);
  if (!e) return { error: "Please fill in your details again." };
  if (!new RegExp(`^estimate-layouts/${e.ref}-\\d+\\.(jpg|png|webp|pdf)$`).test(String(path))) return { error: "The upload did not work. Please try again." };
  e.layoutPath = path;
  e.layoutName = String(fileName ?? "").slice(0, 120) || null;
  e.updatedAt = new Date().toISOString();
  await writeEstimate(e);
  if (!layoutReaderOn()) return { found: [], note: "" };
  const { cfg } = await loadPricing();
  const res = await readLayout(path, cfg.items);
  if ("error" in res) return res;
  e.layoutNote = res.note || null;
  await writeEstimate(e);
  return res;
}

export async function saveEstimate(ref: string, token: string, lines: LineInput[]): Promise<{ ok: true } | { error: string }> {
  const e = await ownEstimate(ref, token);
  if (!e) return { error: "Please fill in your details again." };
  const priced = await priceLines(Array.isArray(lines) ? lines : []);
  if (!priced.lines.length) return { error: "Please add at least one item with its size." };
  Object.assign(e, priced, { updatedAt: new Date().toISOString() });
  try {
    await writeEstimate(e);
  } catch {
    return { error: "Sorry, the estimate could not be saved. Please try again." };
  }
  revalidatePath("/admin/estimates");
  return { ok: true };
}

// ───────────── admin ─────────────

export async function deleteEstimate(fd: FormData) {
  await requireAdmin();
  const ref = String(fd.get("ref") ?? "");
  const e = await readEstimate(ref);
  if (e?.layoutPath) await adminDb().storage.from(BUCKET).remove([e.layoutPath]);
  await deleteEstimateFile(ref);
  revalidatePath("/admin/estimates");
  redirect("/admin/estimates");
}

export async function saveEstimateNote(fd: FormData) {
  await requireAdmin();
  const e = await readEstimate(String(fd.get("ref") ?? ""));
  if (!e) return;
  e.notes = String(fd.get("notes") ?? "").slice(0, 2000);
  await writeEstimate(e);
  revalidatePath(`/admin/estimates/${e.ref}`);
}

const num = (fd: FormData, k: string, min = 0, max = 1_000_000) => {
  const n = Number(String(fd.get(k) ?? "").replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0;
};
const str = (fd: FormData, k: string, max = 120) => String(fd.get(k) ?? "").trim().slice(0, max);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
const UUID = /^[0-9a-f-]{36}$/;

/** Saves the rate list (margin, materials, item types) from the admin Rates page. */
export async function saveEstimateConfig(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const materials: Material[] = [];
  for (let i = 0; i < 60 && fd.has(`m${i}.name`); i++) {
    const name = str(fd, `m${i}.name`);
    if (!name || fd.get(`m${i}.delete`)) continue;
    const group = str(fd, `m${i}.group`) as Material["group"];
    if (!["board", "finish", "liner", "door"].includes(group)) continue;
    const variant = str(fd, `m${i}.variant`, 40);
    materials.push({
      key: str(fd, `m${i}.key`, 30) || slug(name),
      name,
      group,
      sheetSqft: num(fd, `m${i}.sqft`, 0.1, 1000) || 32,
      marketPrice: num(fd, `m${i}.price`),
      variantId: UUID.test(variant) ? variant : null,
    });
  }
  const keys = new Set(materials.map((m) => m.key));
  if (keys.size !== materials.length) return { error: "Two materials have the same name. Please give each a different name." };
  const linerKey = materials.find((m) => m.group === "liner")?.key ?? "";

  const items: ItemType[] = [];
  for (let i = 0; i < 60 && fd.has(`i${i}.name`); i++) {
    const name = str(fd, `i${i}.name`);
    if (!name || fd.get(`i${i}.delete`)) continue;
    const dims = str(fd, `i${i}.dims`) as ItemType["dims"];
    const pick = (k: string) => (keys.has(str(fd, k, 30)) ? str(fd, k, 30) : "");
    items.push({
      key: str(fd, `i${i}.key`, 30) || slug(name),
      name,
      dims: ["wh", "wl", "len"].includes(dims) ? dims : "wh",
      hint: str(fd, `i${i}.hint`, 160),
      defaultBoard: pick(`i${i}.board`),
      defaultFinish: pick(`i${i}.finish`),
      doorKey: pick(`i${i}.door`) || undefined,
      boardFactor: num(fd, `i${i}.boardFactor`, 0, 100),
      finishFactor: num(fd, `i${i}.finishFactor`, 0, 100),
      linerFactor: num(fd, `i${i}.linerFactor`, 0, 100),
      doorFactor: num(fd, `i${i}.doorFactor`, 0, 100),
      consumables: num(fd, `i${i}.consumables`),
      hardware: num(fd, `i${i}.hardware`),
      hardwareFixed: num(fd, `i${i}.hardwareFixed`),
      carpenter: num(fd, `i${i}.carpenter`),
      carpenterFixed: num(fd, `i${i}.carpenterFixed`),
      active: !!fd.get(`i${i}.active`),
    });
  }
  if (new Set(items.map((i) => i.key)).size !== items.length) return { error: "Two items have the same name. Please give each a different name." };
  for (const it of items) {
    if (it.boardFactor > 0 && !it.defaultBoard) return { error: `${it.name}: choose a default board, or set board per unit to 0.` };
    if (it.finishFactor > 0 && !it.defaultFinish) return { error: `${it.name}: choose a default finish, or set finish per unit to 0.` };
    if (it.doorFactor > 0 && !it.doorKey) return { error: `${it.name}: choose the door material, or set door per unit to 0.` };
  }

  const cfg: EstimateConfig = { marginPct: num(fd, "marginPct", 0, 200), linerKey, materials, items };
  const { error } = await adminDb()
    .from("site_settings")
    .upsert({ key: CONFIG_KEY, value: JSON.stringify(cfg), updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  revalidatePath("/admin/estimates/rates");
  return { ok: "Rates saved. New estimates use them straight away." };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function resetEstimateConfig(_prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin();
  await adminDb().from("site_settings").delete().eq("key", CONFIG_KEY);
  revalidatePath("/admin/estimates/rates");
  return { ok: "Starting rates restored." };
}
