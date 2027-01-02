"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/supabase";
import { lookupPincode } from "@/lib/pincode";
import { reviseHardware, totalsOf, type EstimateConfig, type HardwareRule, type ItemType, type LineInput, type Material } from "@/lib/estimate";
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
 * 1. The customer adds items and sizes (no prices shown), optionally uploading a layout
 *    (startDraft + uploadLayout + readUploadedLayout; sizes are read from it when possible).
 * 2. submitEstimate: on "Get my detailed estimate" they give name, mobile and address; the lines are
 *    priced on the server and saved, and only then do they see the estimate.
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

export type DetailsInput = { name: string; phone: string; address: string; locality: string; pincode: string };
export type SubmitInput = DetailsInput & { lines: LineInput[]; ref?: string; token?: string };

const emptyTotals = () => ({ material: 0, hardware: 0, carpenter: 0, cost: 0, margin: 0, price: 0 });

/** A draft estimate (no customer details yet), made only when a layout is uploaded before the details. */
export async function startDraft(): Promise<{ ref: string; token: string } | { error: string }> {
  const now = new Date().toISOString();
  const est: SavedEstimate = {
    ref: newRef(),
    token: newToken(),
    createdAt: now,
    updatedAt: now,
    source: "website",
    draft: true,
    customer: { name: "", phone: "", address: "", locality: "", pincode: "" },
    lines: [],
    totals: emptyTotals(),
    marginPct: 0,
  };
  try {
    await writeEstimate(est);
  } catch {
    return { error: "The upload could not start. Please try again." };
  }
  return { ref: est.ref, token: est.token };
}

async function submit(input: SubmitInput, source: SavedEstimate["source"]): Promise<{ ref: string; token: string } | { error: string }> {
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

  const priced = await priceLines(Array.isArray(input.lines) ? input.lines : []);
  if (!priced.lines.length) return { error: "Please add at least one item with its size." };

  // Continue the draft made for a layout upload, if there is one.
  const draft = input.ref && input.token ? await ownEstimate(input.ref, input.token) : null;
  const now = new Date().toISOString();
  const est: SavedEstimate = {
    ...(draft ?? { ref: newRef(), token: newToken(), createdAt: now }),
    updatedAt: now,
    source,
    draft: false,
    customer: { name, phone, address, locality, pincode: pin.pin, city: pin.status === "found" ? `${pin.district}, ${pin.state}` : null },
    ...priced,
  };
  try {
    await writeEstimate(est);
  } catch {
    return { error: "Sorry, the estimate could not be saved. Please call or WhatsApp us." };
  }
  revalidatePath("/admin/estimates");
  return { ref: est.ref, token: est.token };
}

export async function submitEstimate(input: SubmitInput) {
  return submit(input, "website");
}

export async function adminSubmitEstimate(input: SubmitInput) {
  await requireAdmin();
  return submit(input, "admin");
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

function hardwareRules(fd: FormData, p: string): HardwareRule[] {
  const out: HardwareRule[] = [];
  for (let k = 0; k < 40 && fd.has(`${p}.h${k}.name`); k++) {
    const name = str(fd, `${p}.h${k}.name`, 80);
    if (!name) continue;
    const variant = str(fd, `${p}.h${k}.variant`, 40);
    out.push({
      name,
      perUnit: num(fd, `${p}.h${k}.perUnit`, 0, 100),
      perPiece: num(fd, `${p}.h${k}.perPiece`, 0, 100),
      price: num(fd, `${p}.h${k}.price`),
      fromUnits: num(fd, `${p}.h${k}.from`, 0, 200) || undefined,
      variantId: UUID.test(variant) ? variant : null,
    });
  }
  return out;
}

/** Admin: replace the hardware rows of one saved estimate and work out its totals again. */
export async function saveEstimateHardware(fd: FormData) {
  await requireAdmin();
  const e = await readEstimate(String(fd.get("ref") ?? ""));
  if (!e) return;
  e.lines = e.lines.map((l, j) => {
    if (!fd.has(`l${j}.h0.name`)) return l;
    const rows: { name: string; count: number; price: number }[] = [];
    for (let k = 0; k < 40 && fd.has(`l${j}.h${k}.name`); k++)
      rows.push({ name: str(fd, `l${j}.h${k}.name`, 80), count: Math.round(num(fd, `l${j}.h${k}.count`, 0, 1000)), price: num(fd, `l${j}.h${k}.price`) });
    return reviseHardware(l, rows, e.marginPct);
  });
  e.totals = totalsOf(e.lines);
  e.updatedAt = new Date().toISOString();
  await writeEstimate(e);
  revalidatePath(`/admin/estimates/${e.ref}`);
  revalidatePath("/admin/estimates");
}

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
      hardwareList: hardwareRules(fd, `i${i}`),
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
