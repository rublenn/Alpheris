"use server";

import { after } from "next/server";
import { adminDb } from "@/lib/supabase";
import { notifyDesignRequest } from "@/lib/notify";
import { lookupPincode, type PinResult } from "@/lib/pincode";

/**
 * Free 3D interior design offer (homepage popup).
 * Step 1 (optional): get a one-time link to upload the floor plan straight to
 *   the private "floor-plans" bucket.
 * Step 2: save the request. Only admins can see requests and floor plans.
 */

const FLOOR_PLAN_BUCKET = "floor-plans";

const PLAN_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_PLAN_BYTES = 10 * 1024 * 1024;
const PATH_RE = /^incoming\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

export async function createFloorPlanUpload(contentType: string, size: number) {
  const ext = PLAN_TYPES[contentType];
  if (!ext) return { error: "Please upload the floor plan as a JPG, PNG or PDF." };
  if (!(size > 0) || size > MAX_PLAN_BYTES) return { error: "The floor plan must be 10 MB or smaller." };
  const path = `incoming/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await adminDb().storage.from(FLOOR_PLAN_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "The upload could not start. Please try again, or send the request without it." };
  return { signedUrl: data.signedUrl, path };
}

/** Checks a PIN code while the customer types (the form shows the matching city and areas). */
export async function checkPincode(pin: string): Promise<PinResult> {
  return lookupPincode(pin);
}

/** Rejects obvious junk such as "aaaa", "test", "asdf" or "123" in an address part. */
function looksReal(v: string, min: number) {
  const t = v.toLowerCase().replace(/\s+/g, " ").trim();
  if (t.length < min || !/[a-z]/.test(t)) return false;
  if (/^(.)\1+$/.test(t.replace(/[^a-z0-9]/g, ""))) return false;
  if (/^(test|testing|asdf+|qwerty|abc|xyz|na|n\/a|none|nil|address|home|house)$/.test(t)) return false;
  return true;
}

export type DesignRequestInput = {
  name: string;
  phone: string;
  addressLine: string;
  locality: string;
  pincode: string;
  carpetArea: string;
  propertyType: string;
  notes: string;
  floorPlanPath?: string;
  floorPlanName?: string;
};

export async function submitDesignRequest(input: DesignRequestInput): Promise<{ ok: true } | { error: string }> {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const phone = String(input.phone ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  const areaText = String(input.carpetArea ?? "").replace(/[,\s]/g, "");
  const area = areaText ? Number.parseInt(areaText, 10) : null;
  const propertyType = String(input.propertyType ?? "").trim().slice(0, 40) || null;
  const notes = String(input.notes ?? "").trim().slice(0, 1000);
  const planPath = input.floorPlanPath ? String(input.floorPlanPath) : null;
  const addressLine = String(input.addressLine ?? "").trim().replace(/\s+/g, " ").slice(0, 160);
  const locality = String(input.locality ?? "").trim().replace(/\s+/g, " ").slice(0, 100);

  if (name.length < 2 || name.length > 80) return { error: "Please enter your name." };
  if (!/^[6-9]\d{9}$/.test(phone)) return { error: "Please enter a valid 10-digit mobile number." };
  if (area !== null && (!Number.isFinite(area) || area < 50 || area > 100000))
    return { error: "Carpet area should be in square feet (for example 1200), or leave it empty." };
  if (!looksReal(addressLine, 5)) return { error: "Please enter the house / flat number and building or street of the property." };
  if (!looksReal(locality, 3)) return { error: "Please enter the area or locality of the property, for example Gomti Nagar." };
  // The PIN must be a real Indian PIN code (checked with India Post). If the
  // service is down we still accept it, but mark it as not verified for the team.
  const pin = await lookupPincode(String(input.pincode ?? ""));
  if (pin.status === "missing") return { error: "This PIN code does not exist. Please check the 6-digit PIN of the property." };
  if (planPath && !PATH_RE.test(planPath)) return { error: "The floor plan upload did not work. Please try again." };

  const db = adminDb();

  // Simple protection against repeated clicks / spam: one request per number per 10 minutes.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("design_requests").select("id", { count: "exact", head: true }).eq("phone", phone).gte("created_at", since);
  if (count) return { ok: true };

  if (planPath) {
    // Make sure the file really arrived before linking it.
    const { data: files } = await db.storage.from(FLOOR_PLAN_BUCKET).list("incoming", { search: planPath.slice("incoming/".length) });
    if (!files?.length) return { error: "The floor plan upload did not finish. Please try again." };
  }

  const { data, error } = await db
    .from("design_requests")
    .insert({
      name,
      phone,
      carpet_area_sqft: area,
      property_type: propertyType,
      notes,
      floor_plan_path: planPath,
      floor_plan_name: planPath ? String(input.floorPlanName ?? "").slice(0, 120) || null : null,
      address_line: addressLine,
      locality,
      city: pin.status === "found" ? pin.district : null,
      state: pin.status === "found" ? pin.state : null,
      pincode: pin.pin,
      pin_verified: pin.status === "found",
    })
    .select("id")
    .single();
  if (error || !data) return { error: "Sorry, we could not save your request. Please call or WhatsApp us." };

  const address = [addressLine, locality, pin.status === "found" ? `${pin.district}, ${pin.state}` : "", pin.pin].filter(Boolean).join(", ");
  after(() => notifyDesignRequest({ id: data.id, name, phone, area, type: propertyType, notes, hasPlan: !!planPath, address }));
  return { ok: true };
}
