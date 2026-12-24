"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { updateTag } from "next/cache";
import { adminDb } from "@/lib/supabase";
import { CATALOG_TAG } from "@/lib/shop";

/**
 * A customer writes a review on the website. It is saved by the server with
 * simple spam limits, and shown at once unless the admin has switched
 * "show customer reviews immediately" off.
 */

export type ReviewInput = { name: string; place: string; rating: number; body: string; website?: string; startedAt?: number };

const MAX_PER_DAY = 3;

export async function submitReview(input: ReviewInput): Promise<{ ok: string } | { error: string }> {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const place = String(input.place ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const body = String(input.body ?? "").trim().replace(/\n{3,}/g, "\n\n");
  const rating = Math.round(Number(input.rating));

  // Spam traps: a hidden field people never fill, and forms sent too fast to be typed.
  if (input.website) return { ok: "Thank you for your review!" };
  if (typeof input.startedAt === "number" && Date.now() - input.startedAt < 4000) return { error: "Please take a moment to write your review." };

  if (name.length < 2 || name.length > 60) return { error: "Please enter your name (2 to 60 letters)." };
  if (!(rating >= 1 && rating <= 5)) return { error: "Please choose 1 to 5 stars." };
  if (body.length < 10) return { error: "Please write a few words about your experience (at least 10 letters)." };
  if (body.length > 600) return { error: "Please keep the review under 600 letters." };
  if (/https?:\/\/|www\.|\.com\b|\.in\b/i.test(`${name} ${place} ${body}`)) return { error: "Please remove web links from your review." };

  const h = await headers();
  const ip = (h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "").trim();
  const ipHash = ip ? createHash("sha256").update(`${process.env.SUPABASE_SECRET_KEY ?? ""}|review|${ip}`).digest("hex").slice(0, 32) : null;

  const db = adminDb();
  if (ipHash) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await db.from("site_reviews").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_DAY) return { error: "Thank you! You have already sent reviews today." };
  }

  const { data: setting } = await db.from("site_settings").select("value").eq("key", "reviews-auto-publish").maybeSingle();
  const publish = (setting?.value ?? "on") === "on";

  const { error } = await db.from("site_reviews").insert({
    name,
    place,
    rating,
    body,
    source: "Website",
    review_date: new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10),
    sort_order: 0,
    is_active: publish,
    from_customer: true,
    ip_hash: ipHash,
  });
  if (error) {
    console.error("Review could not be saved", error.message);
    return { error: "Your review could not be sent right now. Please try again." };
  }
  if (publish) updateTag(CATALOG_TAG);
  return { ok: publish ? "Thank you! Your review is now on the website." : "Thank you! Your review will appear after a quick check." };
}
