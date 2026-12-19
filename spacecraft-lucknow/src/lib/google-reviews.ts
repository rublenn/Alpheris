import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { adminDb, isDbConfigured } from "./supabase";

/*
 * Real Google reviews, read live from the Google Places API (New).
 *
 * Google's terms do not allow saving review text in our own database, so only
 * the listing's Place ID is stored (Google allows that). Reviews, rating and
 * count are fetched from Google and held in the page cache for at most an hour
 * (~750 requests a month, inside Google's monthly free allowance for this SKU).
 *
 * Needs GOOGLE_MAPS_API_KEY (server only, never sent to the browser) and a
 * listing chosen in admin. Without either, nothing is shown.
 */

export const GOOGLE_TAG = "google-reviews";
export const PLACE_SETTING = "google-place-id";
const API = "https://places.googleapis.com/v1";

export type GoogleReview = {
  id: string;
  author: string;
  authorUrl: string;
  authorPhoto: string;
  rating: number;
  text: string;
  when: string;
  url: string;
};

export type GoogleListing = {
  placeId: string;
  name: string;
  rating: number;
  count: number;
  mapsUrl: string;
  writeUrl: string;
  reviews: GoogleReview[];
};

const key = () => process.env.GOOGLE_MAPS_API_KEY?.trim() || "";

/** At most this many paid listing requests per day (India time): 30 × 31 = 930, under Google's 1,000 free a month. */
export const DAILY_GOOGLE_LIMIT = 30;

/** Counts one paid request for today and refuses once the daily limit is reached. */
async function spendOneCall() {
  const { data, error } = await adminDb().rpc("google_call_tick");
  if (error) throw new Error(`Could not check the Google request limit: ${error.message}`);
  if (Number(data) > DAILY_GOOGLE_LIMIT) throw new Error(`Daily limit of ${DAILY_GOOGLE_LIMIT} Google requests reached`);
}
export const googleConfigured = () => Boolean(key());

async function google<T>(path: string, fields: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key(), "X-Goog-FieldMask": fields, ...init?.headers },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

/** The Place ID chosen in admin, if any. */
export async function savedPlaceId(): Promise<string> {
  if (!isDbConfigured()) return "";
  const { data } = await adminDb().from("site_settings").select("value").eq("key", PLACE_SETTING).maybeSingle();
  return data?.value?.trim() || "";
}

type PlaceResponse = {
  id?: string;
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: {
    name?: string;
    rating?: number;
    text?: { text?: string };
    originalText?: { text?: string };
    relativePublishTimeDescription?: string;
    googleMapsUri?: string;
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  }[];
};

async function fetchListing(placeId: string): Promise<GoogleListing> {
  await spendOneCall();
  const p = await google<PlaceResponse>(
    `/places/${encodeURIComponent(placeId)}`,
    "id,displayName,rating,userRatingCount,googleMapsUri,reviews",
  );
  return {
    placeId,
    name: p.displayName?.text ?? "",
    rating: Number(p.rating) || 0,
    count: Number(p.userRatingCount) || 0,
    mapsUrl: p.googleMapsUri || `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`,
    writeUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`,
    reviews: (p.reviews ?? [])
      .map((r, i) => ({
        id: r.name || String(i),
        author: r.authorAttribution?.displayName || "Google user",
        authorUrl: r.authorAttribution?.uri || "",
        authorPhoto: r.authorAttribution?.photoUri || "",
        rating: Number(r.rating) || 0,
        text: (r.text?.text || r.originalText?.text || "").trim(),
        when: r.relativePublishTimeDescription || "",
        url: r.googleMapsUri || p.googleMapsUri || "",
      }))
      .filter((r) => r.rating > 0),
  };
}

/** Cached for up to an hour. Throws on failure so a failed call is never cached. */
async function cachedListing(placeId: string): Promise<GoogleListing> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 7200 });
  cacheTag(GOOGLE_TAG);
  return fetchListing(placeId);
}

/** The listing for the homepage, or null when not set up or Google is unreachable. */
export async function getGoogleListing(): Promise<GoogleListing | null> {
  if (!googleConfigured()) return null;
  const placeId = await placeIdCached();
  if (!placeId) return null;
  try {
    return await cachedListing(placeId);
  } catch (e) {
    console.error(`Could not load Google reviews: ${(e as Error).message}`);
    return null;
  }
}

async function placeIdCached(): Promise<string> {
  "use cache";
  cacheLife("hours");
  cacheTag(GOOGLE_TAG);
  return savedPlaceId();
}

export type PlaceMatch = { id: string; name: string; address: string };

/** Admin search: find the shop's Google listing by name and area. */
export async function searchPlaces(query: string): Promise<PlaceMatch[]> {
  const res = await google<{ places?: { id: string; displayName?: { text?: string }; formattedAddress?: string }[] }>(
    "/places:searchText",
    "places.id,places.displayName,places.formattedAddress",
    { method: "POST", body: JSON.stringify({ textQuery: query, pageSize: 5, regionCode: "IN" }) },
  );
  return (res.places ?? []).map((p) => ({ id: p.id, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "" }));
}

/** Admin check: fetch the listing right now, uncached. */
export const previewListing = fetchListing;
