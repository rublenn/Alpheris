"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireAdmin, signInAdmin, signOutAdmin } from "@/lib/admin-auth";
import { adminDb, publicDb, PRODUCT_IMAGE_BUCKET } from "@/lib/supabase";
import { CATALOG_TAG, SOCIAL_KEYS } from "@/lib/shop";
import { GOOGLE_TAG, PLACE_SETTING, googleConfigured, previewListing, searchPlaces, type PlaceMatch } from "@/lib/google-reviews";
import { rupeesToPaise } from "@/lib/money";
import { ORDER_STATUSES } from "@/lib/orders";

/**
 * Everything the admin panel can change. EVERY action starts with
 * requireAdmin(), so these cannot be used without logging in.
 */

export type FormState = { error?: string; ok?: string };

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const flag = (fd: FormData, key: string) => fd.get(key) === "on";
const int = (fd: FormData, key: string, fallback = 0) => {
  const n = parseInt(text(fd, key), 10);
  return Number.isFinite(n) ? n : fallback;
};

async function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function dbError(message: string) {
  if (message.includes("duplicate key") && message.includes("slug")) return "That URL name (slug) is already used. Choose another.";
  if (message.includes("duplicate key") && message.includes("sku")) return "That SKU is already used by another variant.";
  if (message.includes("violates foreign key") || message.includes("still referenced"))
    return "This is still in use (for example, products are linked to it). Move or delete those first.";
  if (message.includes("sale_price")) return "Sale price must be lower than the normal price.";
  if (message.includes("price_paise")) return "Prices must be at least ₹1.";
  return `Could not save: ${message}`;
}

/** After a catalogue change: clear the shop cache and re-render the admin page. */
function catalogChanged() {
  updateTag(CATALOG_TAG);
  refresh();
}

// ───────────── login ─────────────

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const error = await signInAdmin(text(fd, "email"), String(fd.get("password") ?? ""));
  if (error) return { error };
  redirect("/admin");
}

/** Base address of this website, for links in emails. */
async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : (process.env.URL ?? "https://spacecraft-lucknow-preview.netlify.app");
}

/** "Forgot password": emails a reset link, but only to admins. Same answer either way. */
export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = text(fd, "email").toLowerCase();
  const generic = { ok: "If this email has admin access, a link to set a new password has been sent. Check spam too." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email." };
  const { data: isAdmin } = await adminDb().rpc("is_admin_email", { p_email: email });
  if (!isAdmin) return generic;
  const { error } = await publicDb().auth.resetPasswordForEmail(email, { redirectTo: `${await siteOrigin()}/admin/set-password` });
  if (error) {
    console.error("Password reset email failed", error.message);
    return { error: "The email could not be sent right now. Ask the owner for a new set-password link." };
  }
  return generic;
}

/** Sets a new password using the one-time token from an invite / reset link. */
export async function setPasswordAction(accessToken: string, password: string): Promise<FormState> {
  if (password.length < 10) return { error: "Use at least 10 characters." };
  if (password.length > 72) return { error: "Use at most 72 characters." };
  const { data, error } = await publicDb().auth.getUser(accessToken);
  if (error || !data.user) return { error: "This link has expired or was already used. Ask for a new one." };
  const { error: updateError } = await adminDb().auth.admin.updateUserById(data.user.id, { password });
  if (updateError) return { error: `Could not save the password: ${updateError.message}` };
  return { ok: "Password saved. You can log in now." };
}

export async function logoutAction() {
  await signOutAdmin();
  redirect("/admin/login");
}

// ───────────── categories ─────────────

export async function saveCategory(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const name = text(fd, "name");
  if (!name) return { error: "Name is required." };
  const row = {
    name,
    slug: (await slugify(text(fd, "slug") || name)) || "category",
    blurb: text(fd, "blurb"),
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
  };
  const db = adminDb();
  const { error } = id ? await db.from("categories").update(row).eq("id", id) : await db.from("categories").insert(row);
  if (error) return { error: dbError(error.message) };
  catalogChanged();
  return { ok: id ? "Category saved." : `Category “${name}” added.` };
}

export async function deleteCategory(fd: FormData) {
  await requireAdmin();
  const { error } = await adminDb().from("categories").delete().eq("id", text(fd, "id"));
  if (error) redirect(`/admin/categories?error=${encodeURIComponent(dbError(error.message))}`);
  catalogChanged();
  redirect("/admin/categories");
}

// ───────────── subcategories ─────────────

export async function saveSubcategory(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const categoryId = text(fd, "category_id");
  const name = text(fd, "name");
  if (!name) return { error: "Name is required." };
  if (!categoryId) return { error: "Category missing." };
  const row = {
    name,
    slug: (await slugify(text(fd, "slug") || name)) || "type",
    sort_order: int(fd, "sort_order"),
  };
  const db = adminDb();
  const { error } = id
    ? await db.from("subcategories").update(row).eq("id", id).eq("category_id", categoryId)
    : await db.from("subcategories").insert({ ...row, category_id: categoryId });
  if (error) {
    if (error.message.includes("duplicate key")) return { error: "A subcategory with this name already exists here." };
    return { error: dbError(error.message) };
  }
  catalogChanged();
  return { ok: id ? "Subcategory saved." : `Subcategory “${name}” added.` };
}

/** Deleting a subcategory keeps its products; they just have no subcategory any more. */
export async function deleteSubcategory(fd: FormData) {
  await requireAdmin();
  const { error } = await adminDb().from("subcategories").delete().eq("id", text(fd, "id"));
  if (error) throw new Error(dbError(error.message));
  catalogChanged();
}

// ───────────── brands ─────────────

export async function saveBrand(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const name = text(fd, "name");
  if (!name) return { error: "Name is required." };
  const row = {
    name,
    slug: (await slugify(text(fd, "slug") || name)) || "brand",
    description: text(fd, "description"),
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
    is_sample: flag(fd, "is_sample"),
  };
  const db = adminDb();
  const { error } = id ? await db.from("brands").update(row).eq("id", id) : await db.from("brands").insert(row);
  if (error) return { error: dbError(error.message) };
  catalogChanged();
  return { ok: id ? "Brand saved." : `Brand “${name}” added.` };
}

export async function deleteBrand(fd: FormData) {
  await requireAdmin();
  // Products of this brand are kept; their brand becomes empty.
  const { error } = await adminDb().from("brands").delete().eq("id", text(fd, "id"));
  if (error) redirect(`/admin/brands?error=${encodeURIComponent(dbError(error.message))}`);
  catalogChanged();
  redirect("/admin/brands");
}

// ───────────── projects (proof of work) ─────────────

export async function saveProject(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const title = text(fd, "title").slice(0, 80);
  if (!title) return { error: "Title is required." };
  const row = {
    title,
    location: text(fd, "location").slice(0, 80),
    description: text(fd, "description").slice(0, 300),
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
  };
  const db = adminDb();
  if (id) {
    const { error } = await db.from("projects").update(row).eq("id", id);
    if (error) return { error: dbError(error.message) };
    catalogChanged();
    return { ok: "Project saved." };
  }
  const { data, error } = await db.from("projects").insert(row).select("id").single();
  if (error || !data) return { error: dbError(error?.message ?? "Could not add the project.") };
  catalogChanged();
  // Straight to the project page so the photo can be added.
  redirect(`/admin/projects/${data.id}`);
}

export async function deleteProject(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data } = await db.from("projects").delete().eq("id", text(fd, "id")).select("image_path").maybeSingle();
  if (data?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.image_path]);
  catalogChanged();
  redirect("/admin/projects");
}

/** Go back to the default photo for a fixed spot (e.g. a "Why PlyMall" block). */
export async function resetSiteImage(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data } = await db.from("site_images").delete().eq("key", text(fd, "key")).select("image_path").maybeSingle();
  if (data?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.image_path]);
  catalogChanged();
}

// ───────────── reviews ─────────────

export async function saveReview(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const rating = int(fd, "rating", 5);
  const date = text(fd, "review_date");
  const row = {
    name: text(fd, "name").slice(0, 60),
    place: text(fd, "place").slice(0, 60),
    rating: Math.min(5, Math.max(1, rating)),
    body: text(fd, "body").slice(0, 600),
    source: text(fd, "source").slice(0, 40),
    review_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
    updated_at: new Date().toISOString(),
  };
  if (!row.name) return { error: "Customer name is required." };
  if (!row.body) return { error: "Review text is required." };
  const db = adminDb();
  const { error } = id ? await db.from("site_reviews").update(row).eq("id", id) : await db.from("site_reviews").insert(row);
  if (error) return { error: dbError(error.message) };
  catalogChanged();
  return { ok: id ? "Review saved." : "Review added." };
}

export async function deleteReview(fd: FormData) {
  await requireAdmin();
  await adminDb().from("site_reviews").delete().eq("id", text(fd, "id"));
  catalogChanged();
}

export async function saveReviewSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const { error } = await adminDb()
    .from("site_settings")
    .upsert({ key: "reviews-auto-publish", value: flag(fd, "auto") ? "on" : "off", updated_at: new Date().toISOString() });
  if (error) return { error: dbError(error.message) };
  return { ok: "Saved." };
}

// ───────────── Facebook / Instagram buttons ─────────────

/** Accepts a full page link (or a bare handle) and returns a clean https URL on the right site, or null if blank. */
function socialUrl(raw: string, site: "facebook" | "instagram"): string | null | false {
  let v = raw.trim();
  if (!v) return null;
  if (/^@?[A-Za-z0-9._-]{2,80}$/.test(v)) v = `https://www.${site}.com/${v.replace(/^@/, "")}`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  const hosts = site === "facebook" ? ["facebook.com", "fb.com", "fb.me"] : ["instagram.com", "instagr.am"];
  const host = u.hostname.toLowerCase().replace(/^(www|m|web)\./, "");
  if (!hosts.includes(host) || u.pathname.length < 2) return false;
  u.protocol = "https:";
  return u.toString().slice(0, 300);
}

export async function saveSocialLinks(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const fb = socialUrl(text(fd, "facebook"), "facebook");
  const ig = socialUrl(text(fd, "instagram"), "instagram");
  if (fb === false) return { error: "The Facebook link should look like https://www.facebook.com/yourpage" };
  if (ig === false) return { error: "The Instagram link should look like https://www.instagram.com/yourpage" };
  const db = adminDb().from("site_settings");
  const now = new Date().toISOString();
  for (const [key, value] of [[SOCIAL_KEYS.facebook, fb], [SOCIAL_KEYS.instagram, ig]] as const) {
    const { error } = value ? await db.upsert({ key, value, updated_at: now }) : await db.delete().eq("key", key);
    if (error) return { error: dbError(error.message) };
  }
  catalogChanged();
  return { ok: "Saved. The buttons now show on the website (empty link = button hidden)." };
}

// ───────────── Google reviews ─────────────

export type PlaceSearchState = { error?: string; matches?: PlaceMatch[] };

export async function findGooglePlace(_prev: PlaceSearchState, fd: FormData): Promise<PlaceSearchState> {
  await requireAdmin();
  if (!googleConfigured()) return { error: "The Google API key is not set up yet (GOOGLE_MAPS_API_KEY in Netlify)." };
  const q = text(fd, "q").slice(0, 120);
  if (q.length < 3) return { error: "Type the shop name and area, e.g. PlyMall Purvanchal Panels Lucknow." };
  try {
    const matches = await searchPlaces(q);
    return matches.length ? { matches } : { error: "No Google listing found. Try the exact name shown on Google Maps." };
  } catch (e) {
    console.error(e);
    return { error: "Google did not answer. Check that the API key is correct and Places API (New) is enabled." };
  }
}

export async function saveGooglePlace(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "place_id");
  if (id && !/^[A-Za-z0-9_-]{10,300}$/.test(id)) return { error: "That does not look like a Google listing." };
  if (id) {
    if (!googleConfigured()) return { error: "The Google API key is not set up yet (GOOGLE_MAPS_API_KEY in Netlify)." };
    try {
      await previewListing(id);
    } catch (e) {
      console.error(e);
      return { error: "Google could not load this listing. Check the API key and try again." };
    }
  }
  const db = adminDb().from("site_settings");
  const { error } = id
    ? await db.upsert({ key: PLACE_SETTING, value: id, updated_at: new Date().toISOString() })
    : await db.delete().eq("key", PLACE_SETTING);
  if (error) return { error: dbError(error.message) };
  updateTag(GOOGLE_TAG);
  updateTag(CATALOG_TAG);
  refresh();
  return { ok: id ? "Connected. Google reviews now show on the homepage." : "Disconnected. Google reviews are hidden." };
}

// ───────────── star products ─────────────

/** Add or remove a product from the homepage star products. */
export async function setStarProduct(fd: FormData) {
  await requireAdmin();
  const id = text(fd, "id");
  const on = text(fd, "on") === "1";
  const db = adminDb();
  let star_order = 0;
  if (on) {
    const { data } = await db.from("products").select("star_order").eq("is_featured", true).order("star_order", { ascending: false }).limit(1);
    star_order = (data?.[0]?.star_order ?? 0) + 1;
  }
  await db.from("products").update({ is_featured: on, star_order }).eq("id", id);
  catalogChanged();
}

/** Move a star product one place up or down. */
export async function moveStarProduct(fd: FormData) {
  await requireAdmin();
  const id = text(fd, "id");
  const dir = text(fd, "dir") === "up" ? -1 : 1;
  const db = adminDb();
  const { data } = await db.from("products").select("id").eq("is_featured", true).order("star_order").order("name");
  const ids = (data ?? []).map((r) => r.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((pid, n) => db.from("products").update({ star_order: n + 1 }).eq("id", pid)));
  catalogChanged();
}

// ───────────── services ─────────────

export async function saveService(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const name = text(fd, "name").slice(0, 80);
  if (!name) return { error: "Name is required." };
  const row = {
    name,
    slug: (await slugify(text(fd, "slug") || name)) || "service",
    summary: text(fd, "summary").slice(0, 400),
    includes: text(fd, "includes")
      .split("\n")
      .map((l) => l.replace(/^[-•*\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 12),
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
  };
  const db = adminDb();
  if (id) {
    const { error } = await db.from("services").update(row).eq("id", id);
    if (error) return { error: dbError(error.message) };
    catalogChanged();
    return { ok: "Service saved." };
  }
  const { data, error } = await db.from("services").insert(row).select("id").single();
  if (error || !data) return { error: dbError(error?.message ?? "Could not add the service.") };
  catalogChanged();
  redirect(`/admin/services/${data.id}`);
}

export async function deleteService(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data } = await db.from("services").delete().eq("id", text(fd, "id")).select("image_path").maybeSingle();
  if (data?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.image_path]);
  catalogChanged();
  redirect("/admin/services");
}

export async function removeServiceImage(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const id = text(fd, "id");
  const { data } = await db.from("services").select("image_path").eq("id", id).single();
  await db.from("services").update({ image_url: null, image_path: null }).eq("id", id);
  if (data?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.image_path]);
  catalogChanged();
}

// ───────────── catalogues (PDF downloads) ─────────────

const CATALOGUE_BUCKET = "catalogues";

export async function saveCatalogue(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const title = text(fd, "title").slice(0, 100);
  if (!title) return { error: "Title is required." };
  const row = {
    title,
    description: text(fd, "description").slice(0, 300),
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
  };
  const db = adminDb();
  if (id) {
    const { error } = await db.from("catalogues").update(row).eq("id", id);
    if (error) return { error: dbError(error.message) };
    catalogChanged();
    return { ok: "Catalogue saved." };
  }
  const { data, error } = await db.from("catalogues").insert(row).select("id").single();
  if (error || !data) return { error: dbError(error?.message ?? "Could not add the catalogue.") };
  catalogChanged();
  redirect(`/admin/catalogues/${data.id}`);
}

/** Step 1 of a PDF upload: a one-time link; the browser sends the file straight to storage. */
export async function createCatalogueUpload(id: string, contentType: string, size: number) {
  await requireAdmin();
  if (contentType !== "application/pdf") return { error: "Please upload a PDF file." };
  if (size > 50 * 1024 * 1024) return { error: "The PDF must be 50 MB or smaller." };
  const path = `${id}/${crypto.randomUUID()}.pdf`;
  const { data, error } = await adminDb().storage.from(CATALOGUE_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: `Upload could not start: ${error?.message}` };
  return { signedUrl: data.signedUrl, path };
}

/** Step 2: the PDF is uploaded, record it (and remove the old file). */
export async function finishCatalogueUpload(id: string, path: string, size: number) {
  await requireAdmin();
  if (!path.startsWith(`${id}/`)) return { error: "Bad upload path." };
  const db = adminDb();
  const url = db.storage.from(CATALOGUE_BUCKET).getPublicUrl(path).data.publicUrl;
  const { data: old } = await db.from("catalogues").select("file_path").eq("id", id).single();
  const { error } = await db.from("catalogues").update({ file_url: url, file_path: path, file_size: Math.round(size) }).eq("id", id);
  if (error) return { error: dbError(error.message) };
  if (old?.file_path) await db.storage.from(CATALOGUE_BUCKET).remove([old.file_path]);
  catalogChanged();
  return { ok: true };
}

export async function deleteCatalogue(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data } = await db.from("catalogues").delete().eq("id", text(fd, "id")).select("file_path, cover_path").maybeSingle();
  if (data?.file_path) await db.storage.from(CATALOGUE_BUCKET).remove([data.file_path]);
  if (data?.cover_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.cover_path]);
  catalogChanged();
  redirect("/admin/catalogues");
}

// ───────────── products ─────────────

function parseSpecs(input: string) {
  const specs: Record<string, string> = {};
  for (const line of input.split("\n")) {
    const at = line.indexOf(":");
    if (at < 1) continue;
    const key = line.slice(0, at).trim().slice(0, 60);
    const value = line.slice(at + 1).trim().slice(0, 300);
    if (key && value) specs[key] = value;
  }
  return specs;
}

export async function saveProduct(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const name = text(fd, "name");
  const categoryId = text(fd, "category_id");
  if (!name) return { error: "Name is required." };
  if (!categoryId) return { error: "Choose a category." };
  const row = {
    name,
    slug: (await slugify(text(fd, "slug") || name)) || "product",
    category_id: categoryId,
    subcategory_id: text(fd, "subcategory_id") || null,
    brand_id: text(fd, "brand_id") || null,
    description: text(fd, "description"),
    material: text(fd, "material") || null,
    specifications: parseSpecs(String(fd.get("specifications") ?? "")),
    is_active: flag(fd, "is_active"),
    is_featured: flag(fd, "is_featured"),
    is_sample: flag(fd, "is_sample"),
    gst_rate: Number(text(fd, "gst_rate")),
    hsn_code: text(fd, "hsn_code") || null,
    price_unit: text(fd, "price_unit") || null,
  };
  if (!Number.isFinite(row.gst_rate) || row.gst_rate < 0 || row.gst_rate > 40) return { error: "GST rate must be between 0 and 40." };
  if (row.hsn_code && !/^\d{4,8}$/.test(row.hsn_code)) return { error: "HSN code must be 4 to 8 digits." };
  const db = adminDb();
  if (row.subcategory_id) {
    const { data: sub } = await db.from("subcategories").select("category_id").eq("id", row.subcategory_id).maybeSingle();
    if (!sub || sub.category_id !== categoryId) row.subcategory_id = null;
  }
  if (id) {
    const { error } = await db.from("products").update(row).eq("id", id);
    if (error) return { error: dbError(error.message) };
    catalogChanged();
    return { ok: "Product saved." };
  }
  const { data, error } = await db.from("products").insert(row).select("id").single();
  if (error) return { error: dbError(error.message) };
  updateTag(CATALOG_TAG);
  redirect(`/admin/products/${data.id}?created=1`);
}

export async function deleteProduct(fd: FormData) {
  await requireAdmin();
  const id = text(fd, "id");
  const db = adminDb();
  const { data: images } = await db.from("product_images").select("storage_path").eq("product_id", id);
  const { error } = await db.from("products").delete().eq("id", id);
  if (error) redirect(`/admin/products/${id}?error=${encodeURIComponent(dbError(error.message))}`);
  const paths = (images ?? []).map((i) => i.storage_path).filter(Boolean) as string[];
  if (paths.length) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove(paths);
  updateTag(CATALOG_TAG);
  redirect("/admin/products");
}

// ───────────── variants & stock ─────────────

export async function saveVariant(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(fd, "id");
  const productId = text(fd, "product_id");
  const label = text(fd, "label");
  let sku = text(fd, "sku").toUpperCase();
  if (!label) return { error: "Option name is required (e.g. “8 ft × 4 ft, Matt”)." };
  // SKU is optional: a new option without one gets an automatic code (orders and invoices need one);
  // an existing option keeps its current code when the box is left empty.
  if (!sku && !id) sku = `SC-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  let price: number | null, sale: number | null;
  try {
    price = rupeesToPaise(fd.get("price"));
    sale = rupeesToPaise(fd.get("sale_price"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (sale != null && price == null) return { error: "Add a normal price before a sale price." };
  if (sale != null && price != null && sale >= price) return { error: "Sale price must be lower than the normal price." };

  const row = {
    product_id: productId,
    label,
    ...(sku ? { sku } : {}),
    colour: text(fd, "colour") || null,
    thickness: text(fd, "thickness").slice(0, 40) || null,
    finish: text(fd, "finish") || null,
    dimensions: text(fd, "dimensions") || null,
    price_paise: price,
    sale_price_paise: sale,
    sort_order: int(fd, "sort_order"),
    is_active: flag(fd, "is_active"),
  };
  const db = adminDb();

  // The shop does not track stock, so only the option details and price are saved.
  const { error } = id
    ? await db.from("variants").update(row).eq("id", id)
    : await db.from("variants").insert(row);
  if (error) return { error: dbError(error.message) };
  catalogChanged();
  return { ok: id ? `Saved “${label}”.` : `Added “${label}”.` };
}

type SizeRow = { id?: string; thickness: string; size: string; price: string; sale: string; label?: string };

/**
 * Thickness × size price table for one product (plywood, boards, doors).
 * Rows with an id are updated, new rows are added, and options of this product
 * that are no longer in the table are deleted.
 */
export async function saveSizePriceTable(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const productId = text(fd, "product_id");
  let rows: SizeRow[];
  try {
    rows = JSON.parse(String(fd.get("rows") ?? "[]"));
    if (!Array.isArray(rows)) throw new Error();
  } catch {
    return { error: "Could not read the table. Reload the page and try again." };
  }
  if (!productId) return { error: "No product selected." };
  rows = rows
    .map((r) => ({ ...r, thickness: String(r.thickness ?? "").trim().slice(0, 40), size: String(r.size ?? "").trim().slice(0, 80) }))
    .filter((r) => r.thickness || r.size || String(r.price ?? "").trim());
  if (!rows.length) return { error: "Add at least one size with a thickness." };

  const seen = new Set<string>();
  const prepared = [];
  for (const [i, r] of rows.entries()) {
    if (!r.size && !r.thickness) return { error: `Row ${i + 1}: add a thickness or a size.` };
    const key = `${r.thickness.toLowerCase()}|${r.size.toLowerCase()}`;
    if (seen.has(key)) return { error: `“${[r.thickness, r.size].filter(Boolean).join(" · ")}” is in the table twice.` };
    seen.add(key);
    let price: number | null, sale: number | null;
    try {
      price = rupeesToPaise(r.price);
      sale = rupeesToPaise(r.sale);
    } catch (e) {
      return { error: `${[r.thickness, r.size].filter(Boolean).join(" · ")}: ${(e as Error).message}` };
    }
    if (sale != null && price == null) return { error: `${r.thickness} ${r.size}: add a price before a sale price.` };
    if (sale != null && price != null && sale >= price) return { error: `${r.thickness} ${r.size}: sale price must be lower than the price.` };
    prepared.push({
      id: r.id || null,
      row: {
        product_id: productId,
        label: [r.thickness, r.size].filter(Boolean).join(" · "),
        thickness: r.thickness || null,
        dimensions: r.size || null,
        price_paise: price,
        sale_price_paise: sale,
        sort_order: i,
        is_active: true,
      },
    });
  }

  const db = adminDb();
  const { data: existing, error: readErr } = await db.from("variants").select("id").eq("product_id", productId);
  if (readErr) return { error: dbError(readErr.message) };
  const keep = new Set(prepared.map((p) => p.id).filter(Boolean));
  const drop = (existing ?? []).map((v) => v.id).filter((id) => !keep.has(id));

  for (const p of prepared.filter((p) => p.id)) {
    const { error } = await db.from("variants").update(p.row).eq("id", p.id!).eq("product_id", productId);
    if (error) return { error: dbError(error.message) };
  }
  const inserts = prepared
    .filter((p) => !p.id)
    .map((p) => ({ ...p.row, sku: `SC-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}` }));
  if (inserts.length) {
    const { error } = await db.from("variants").insert(inserts);
    if (error) return { error: dbError(error.message) };
  }
  if (drop.length) {
    const { error } = await db.from("variants").delete().in("id", drop);
    if (error) return { error: dbError(error.message) };
  }
  catalogChanged();
  const t = new Set(prepared.map((p) => p.row.thickness ?? "")).size;
  return { ok: `Saved ${prepared.length} size${prepared.length === 1 ? "" : "s"} in ${t} thickness${t === 1 ? "" : "es"}.` };
}

/**
 * One price for every option at once: all options of one product, or of every
 * product in one category. An empty sale price removes any sale price.
 */
export async function applyPriceToAll(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const scope = text(fd, "scope");
  const id = text(fd, "id");
  if ((scope !== "product" && scope !== "category") || !id) return { error: "Nothing selected." };

  let price: number | null, sale: number | null;
  try {
    price = rupeesToPaise(fd.get("price"));
    sale = rupeesToPaise(fd.get("sale_price"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (price == null) return { error: "Enter the price to apply." };
  if (sale != null && sale >= price) return { error: "Sale price must be lower than the normal price." };

  const db = adminDb();
  let productIds = [id];
  if (scope === "category") {
    const { data, error } = await db.from("products").select("id").eq("category_id", id);
    if (error) return { error: dbError(error.message) };
    productIds = (data ?? []).map((p) => p.id as string);
    if (!productIds.length) return { error: "This category has no products yet." };
  }

  const { data, error } = await db
    .from("variants")
    .update({ price_paise: price, sale_price_paise: sale })
    .in("product_id", productIds)
    .select("id");
  if (error) return { error: dbError(error.message) };
  if (!data?.length) return { error: "No options found to update." };
  catalogChanged();
  const where = scope === "category" ? ` in ${productIds.length} product${productIds.length === 1 ? "" : "s"}` : "";
  return { ok: `Price applied to ${data.length} option${data.length === 1 ? "" : "s"}${where}.` };
}

/**
 * Discount for one product, a whole category or the whole shop. Works on each
 * option's normal price: the sale price becomes "price minus X%" or
 * "price minus ₹X". Options without a price are left alone. mode=remove
 * clears the sale prices instead.
 */
export async function applyDiscount(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const scope = text(fd, "scope");
  const id = text(fd, "id");
  const mode = text(fd, "mode") === "remove" ? "remove" : "apply";
  if (!["product", "category", "all"].includes(scope) || (scope !== "all" && !id)) return { error: "Choose what the discount is for." };

  const kind = text(fd, "kind") === "flat" ? "flat" : "percent";
  let percent = 0;
  let flatPaise = 0;
  if (mode === "apply") {
    if (kind === "percent") {
      percent = Number(String(fd.get("value") ?? "").trim());
      if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) return { error: "Enter a discount between 1 and 99 %." };
    } else {
      let v: number | null;
      try {
        v = rupeesToPaise(fd.get("value"));
      } catch (e) {
        return { error: (e as Error).message };
      }
      if (v == null || v <= 0) return { error: "Enter the discount amount in ₹." };
      flatPaise = v;
    }
  }

  const db = adminDb();
  let productIds: string[] | null = null;
  if (scope === "product") productIds = [id];
  if (scope === "category") {
    const { data, error } = await db.from("products").select("id").eq("category_id", id);
    if (error) return { error: dbError(error.message) };
    productIds = (data ?? []).map((p) => p.id as string);
    if (!productIds.length) return { error: "This category has no products yet." };
  }

  // Read every priced option (in pages, the database returns at most 1000 rows at a time).
  const rows: { id: string; price_paise: number }[] = [];
  const chunks = productIds ? Array.from({ length: Math.ceil(productIds.length / 200) }, (_, i) => productIds!.slice(i * 200, i * 200 + 200)) : [null];
  for (const chunk of chunks) {
    for (let from = 0; ; from += 1000) {
      let q = db.from("variants").select("id, price_paise").not("price_paise", "is", null).order("id").range(from, from + 999);
      if (chunk) q = q.in("product_id", chunk);
      const { data, error } = await q;
      if (error) return { error: dbError(error.message) };
      rows.push(...((data ?? []) as { id: string; price_paise: number }[]));
      if (!data || data.length < 1000) break;
    }
  }
  if (!rows.length) return { error: "No options with a price found. Set prices first." };

  // Group options that end up with the same sale price, so each group is one update.
  const groups = new Map<string, string[]>();
  let skipped = 0;
  for (const r of rows) {
    let sale: number | null = null;
    if (mode === "apply") {
      sale = kind === "percent" ? Math.round((r.price_paise * (100 - percent)) / 100) : r.price_paise - flatPaise;
      if (sale <= 0 || sale >= r.price_paise) {
        skipped++;
        continue;
      }
    }
    const key = String(sale);
    groups.set(key, [...(groups.get(key) ?? []), r.id]);
  }
  if (!groups.size) return { error: "The discount is bigger than every price, nothing was changed." };

  let changed = 0;
  for (const [key, ids] of groups) {
    for (let i = 0; i < ids.length; i += 300) {
      const part = ids.slice(i, i + 300);
      const { error } = await db
        .from("variants")
        .update({ sale_price_paise: key === "null" ? null : Number(key) })
        .in("id", part);
      if (error) return { error: dbError(error.message) };
      changed += part.length;
    }
  }
  catalogChanged();
  const s = (n: number) => (n === 1 ? "" : "s");
  if (mode === "remove") return { ok: `Discount removed from ${changed} option${s(changed)}.` };
  const label = kind === "percent" ? `${percent}% off` : `₹${(flatPaise / 100).toLocaleString("en-IN")} off`;
  return { ok: `${label} applied to ${changed} option${s(changed)}.${skipped ? ` ${skipped} skipped (discount bigger than their price).` : ""}` };
}

export async function deleteVariant(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data, error } = await db.from("variants").delete().eq("id", text(fd, "id")).select("image_path, thumb_path").maybeSingle();
  if (error) throw new Error(dbError(error.message));
  const files = [data?.image_path, data?.thumb_path].filter(Boolean) as string[];
  if (files.length) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove(files);
  catalogChanged();
}

// ───────────── photos ─────────────

type ImageTarget = "product" | "category" | "variant" | "brand" | "project" | "service" | "catalogue" | "site";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/**
 * Step 1 of a photo upload: the server hands out a one-time upload link, and
 * the browser sends the file straight to Supabase Storage (no size limits on
 * our server, and the secret key never reaches the browser).
 */
export async function createImageUpload(target: { kind: ImageTarget; id: string }, contentType: string, size: number) {
  await requireAdmin();
  const ext = IMAGE_TYPES[contentType];
  if (!ext) return { error: "Please upload a JPG, PNG, WebP or AVIF image." };
  if (size > 5 * 1024 * 1024) return { error: "Each photo must be 5 MB or smaller." };
  const path = `${target.kind}/${target.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await adminDb().storage.from(PRODUCT_IMAGE_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: `Upload could not start: ${error?.message}` };
  return { signedUrl: data.signedUrl, path };
}

/** Step 2: the file is uploaded, record it. */
export async function finishImageUpload(target: { kind: ImageTarget; id: string }, path: string, alt: string) {
  await requireAdmin();
  if (!path.startsWith(`${target.kind}/${target.id}/`)) return { error: "Bad upload path." };
  const db = adminDb();
  const url = db.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;

  if (target.kind === "variant") {
    const { data: old } = await db.from("variants").select("image_path, thumb_path").eq("id", target.id).single();
    await db.from("variants").update({ image_url: url, image_path: path, thumb_url: null, thumb_path: null }).eq("id", target.id);
    const stale = [old?.image_path, old?.thumb_path].filter(Boolean) as string[];
    if (stale.length) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove(stale);
  } else if (target.kind === "site") {
    if (!/^[a-z0-9-]{1,40}$/.test(target.id)) return { error: "Bad photo spot." };
    const { data: old } = await db.from("site_images").select("image_path").eq("key", target.id).maybeSingle();
    const { error } = await db.from("site_images").upsert({ key: target.id, image_url: url, image_path: path, updated_at: new Date().toISOString() });
    if (error) return { error: dbError(error.message) };
    if (old?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([old.image_path]);
  } else if (target.kind === "service" || target.kind === "catalogue") {
    const table = target.kind === "service" ? "services" : "catalogues";
    const [urlCol, pathCol] = target.kind === "service" ? ["image_url", "image_path"] : ["cover_url", "cover_path"];
    const { data: old } = await db.from(table).select(pathCol).eq("id", target.id).single();
    await db.from(table).update({ [urlCol]: url, [pathCol]: path }).eq("id", target.id);
    const oldPath = (old as Record<string, string | null> | null)?.[pathCol];
    if (oldPath) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([oldPath]);
  } else if (target.kind === "project") {
    const { data: old } = await db.from("projects").select("image_path").eq("id", target.id).single();
    await db.from("projects").update({ image_url: url, image_path: path }).eq("id", target.id);
    if (old?.image_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([old.image_path]);
  } else if (target.kind === "brand") {
    const { data: old } = await db.from("brands").select("logo_url").eq("id", target.id).single();
    await db.from("brands").update({ logo_url: url }).eq("id", target.id);
    const oldPath = old?.logo_url?.split(`/${PRODUCT_IMAGE_BUCKET}/`)[1];
    if (oldPath) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([oldPath]);
  } else if (target.kind === "category") {
    const { data: old } = await db.from("categories").select("image_url").eq("id", target.id).single();
    await db.from("categories").update({ image_url: url }).eq("id", target.id);
    const oldPath = old?.image_url?.split(`/${PRODUCT_IMAGE_BUCKET}/`)[1];
    if (oldPath) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([oldPath]);
  } else {
    const { count } = await db.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", target.id);
    const { error } = await db
      .from("product_images")
      .insert({ product_id: target.id, url, storage_path: path, alt: alt.slice(0, 200), sort_order: count ?? 0 });
    if (error) return { error: dbError(error.message) };
  }
  catalogChanged();
  return { ok: true };
}

export async function deleteImage(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const { data } = await db.from("product_images").delete().eq("id", text(fd, "id")).select("storage_path").single();
  if (data?.storage_path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([data.storage_path]);
  catalogChanged();
}

export async function makeCoverImage(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const productId = text(fd, "product_id");
  const { data } = await db.from("product_images").select("id").eq("product_id", productId).order("sort_order");
  const ids = (data ?? []).map((r) => r.id);
  const chosen = text(fd, "id");
  const ordered = [chosen, ...ids.filter((i) => i !== chosen)];
  await Promise.all(ordered.map((id, i) => db.from("product_images").update({ sort_order: i }).eq("id", id)));
  catalogChanged();
}

export async function removeCategoryImage(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const id = text(fd, "id");
  const { data } = await db.from("categories").select("image_url").eq("id", id).single();
  await db.from("categories").update({ image_url: null }).eq("id", id);
  const path = data?.image_url?.split(`/${PRODUCT_IMAGE_BUCKET}/`)[1];
  if (path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
  catalogChanged();
}

export async function removeBrandLogo(fd: FormData) {
  await requireAdmin();
  const db = adminDb();
  const id = text(fd, "id");
  const { data } = await db.from("brands").select("logo_url").eq("id", id).single();
  await db.from("brands").update({ logo_url: null }).eq("id", id);
  const path = data?.logo_url?.split(`/${PRODUCT_IMAGE_BUCKET}/`)[1];
  if (path) await db.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
  catalogChanged();
}

// ───────────── orders ─────────────

export async function updateOrderStatus(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const status = text(fd, "status");
  if (!(ORDER_STATUSES as readonly string[]).includes(status)) return { error: "Unknown status." };
  const { error } = await adminDb().rpc("set_order_status", {
    p_order_id: text(fd, "id"),
    p_status: status,
    p_note: text(fd, "note") || null,
  });
  if (error) {
    return { error: error.message.includes("ALREADY_CANCELLED") ? "A cancelled order cannot be changed." : dbError(error.message) };
  }
  if (status === "cancelled") updateTag(CATALOG_TAG); // stock may have been returned
  refresh();
  return { ok: "Status updated." };
}

// ───────────── free 3D design requests ─────────────

const DESIGN_STATUSES = ["new", "contacted", "design_sent", "closed"];

export async function updateDesignRequest(fd: FormData) {
  await requireAdmin();
  const status = text(fd, "status");
  if (!DESIGN_STATUSES.includes(status)) return;
  await adminDb()
    .from("design_requests")
    .update({ status, admin_notes: text(fd, "admin_notes").slice(0, 2000) })
    .eq("id", text(fd, "id"));
  refresh();
}
