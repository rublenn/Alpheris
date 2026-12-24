/**
 * Indian PIN code check against India Post's public directory
 * (api.postalpincode.in). Only the 6-digit PIN is sent.
 *
 * - "found": real PIN; gives the district, state and post office areas.
 * - "missing": India Post has no such PIN, so the address is wrong.
 * - "unavailable": the service did not answer; callers should not block the customer.
 */
export type PinResult =
  | { status: "found"; pin: string; district: string; state: string; areas: string[] }
  | { status: "missing"; pin: string }
  | { status: "unavailable"; pin: string };

export const PIN_RE = /^[1-9]\d{5}$/;

type PostOffice = { Name?: string; District?: string; State?: string };

export async function lookupPincode(raw: string): Promise<PinResult> {
  const pin = String(raw ?? "").replace(/\D/g, "");
  if (!PIN_RE.test(pin)) return { status: "missing", pin };
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return { status: "unavailable", pin };
    const body = (await res.json()) as { Status?: string; PostOffice?: PostOffice[] | null }[];
    const first = Array.isArray(body) ? body[0] : null;
    if (!first) return { status: "unavailable", pin };
    const offices = (first.PostOffice ?? []).filter((o) => o?.District && o?.State);
    if (first.Status !== "Success" || !offices.length) return { status: "missing", pin };
    const areas = [...new Set(offices.map((o) => String(o.Name ?? "").trim()).filter(Boolean))].slice(0, 30);
    return { status: "found", pin, district: String(offices[0].District), state: String(offices[0].State), areas };
  } catch {
    return { status: "unavailable", pin };
  }
}
