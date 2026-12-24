import "server-only";
import { adminDb } from "./supabase";
import { getOrderById } from "./orders";
import { formatINR } from "./money";

/**
 * Emails the shop when an order is paid, using Resend (resend.com).
 *   RESEND_API_KEY     , from resend.com → API Keys
 *   ORDER_ALERT_EMAIL  , who gets the alert (comma-separated for several)
 *   ORDER_ALERT_FROM   , optional sender. Until a domain is verified in Resend,
 *                         keep the default; it can only send to the Resend account's own email.
 * If the key or email is missing, nothing is sent (orders still work).
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function notifyNewOrder(orderId: string) {
  const key = process.env.RESEND_API_KEY;
  const to = (process.env.ORDER_ALERT_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!key || !to.length) return;

  const db = adminDb();
  // Claim the alert first, so the browser and the webhook never both send it.
  const { data: claimed } = await db
    .from("orders")
    .update({ alert_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("alert_sent_at", null)
    .select("id")
    .maybeSingle();
  if (!claimed) return;

  const order = await getOrderById(orderId);
  if (!order) return;

  const site = process.env.URL ?? "https://spacecraft-lucknow-preview.netlify.app"; // Netlify sets URL
  const items = order.items.map((i) => `${i.productName}, ${i.variantLabel} (${i.sku}) × ${i.quantity} = ${formatINR(i.lineTotalPaise)}`);
  const text = [
    `New paid order ${order.orderNumber}, ${formatINR(order.totalPaise)}`,
    "",
    ...items,
    "",
    `Customer: ${order.customerName}, +91 ${order.customerPhone}, ${order.customerEmail}`,
    order.customerGstin ? `Business: ${order.customerBusinessName}, GSTIN ${order.customerGstin}` : "",
    `Invoice: ${order.invoiceNumber ?? ""}`,
    `Address: ${order.address.join(", ")}`,
    order.notes ? `Notes: ${order.notes}` : "",
    "",
    `Open in admin: ${site}/admin/orders/${order.id}`,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.ORDER_ALERT_FROM || "PlyMall Orders <onboarding@resend.dev>",
        to,
        subject: `🛒 New order ${order.orderNumber}, ${formatINR(order.totalPaise)}`,
        text,
        html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${esc(text)}</pre>`,
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error("Order alert email failed", e);
    // Let the next confirmation (e.g. the webhook) try again.
    await db.from("orders").update({ alert_sent_at: null }).eq("id", orderId);
  }
}

/** Emails the shop about a new free-3D-design request (same Resend settings as orders). */
type DesignRequestAlert = { id: string; name: string; phone: string; area: number | null; type: string | null; notes: string; hasPlan: boolean; address?: string };

/** Tell the shop about a new free 3D design request: WhatsApp and/or email, whichever is set up. */
export async function notifyDesignRequest(r: DesignRequestAlert) {
  await Promise.all([whatsappDesignRequest(r), emailDesignRequest(r)]);
}

/**
 * WhatsApp alert through Meta's WhatsApp Cloud API, sent from the shop's
 * business sender number to the staff numbers in WHATSAPP_ALERT_TO.
 * Uses an approved message template (required for business-started chats).
 *
 * Netlify environment variables:
 *   WHATSAPP_TOKEN            permanent access token (system user), secret
 *   WHATSAPP_PHONE_NUMBER_ID  "Phone number ID" of the sender number
 *   WHATSAPP_ALERT_TO         receiving numbers with country code, comma separated, e.g. 918882226272
 *   WHATSAPP_TEMPLATE         template name (default design_request_alert)
 *   WHATSAPP_TEMPLATE_LANG    template language code (default en)
 * The template body has 5 variables: name, phone, carpet area, property, floor plan.
 */
async function whatsappDesignRequest(r: DesignRequestAlert) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const to = (process.env.WHATSAPP_ALERT_TO ?? "").split(",").map((s) => s.replace(/\D/g, "")).filter((s) => s.length >= 10);
  if (!token || !phoneId || !to.length) return;
  const version = process.env.WHATSAPP_GRAPH_VERSION || "v23.0";
  // Template variables may not contain new lines, tabs or long runs of spaces.
  const clean = (v: string) => v.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 200) || "-";
  const params = [
    r.name,
    `+91 ${r.phone}`,
    r.area ? `${r.area} sq ft` : "not given",
    r.type || "not given",
    r.hasPlan ? "uploaded (see admin panel)" : "not uploaded",
  ].map((text) => ({ type: "text", text: clean(text) }));

  await Promise.all(
    to.map(async (number) => {
      try {
        const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: number,
            type: "template",
            template: {
              name: process.env.WHATSAPP_TEMPLATE || "design_request_alert",
              language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
              components: [{ type: "body", parameters: params }],
            },
          }),
        });
        if (!res.ok) {
          const body = (await res.text()).slice(0, 300);
          console.error(`WhatsApp alert failed for request ${r.id} (${res.status}): ${body}`);
        }
      } catch (e) {
        // A WhatsApp problem must never lose the lead; it is already saved.
        console.error(`WhatsApp alert failed for request ${r.id}:`, e instanceof Error ? e.message : e);
      }
    }),
  );
}

async function emailDesignRequest(r: DesignRequestAlert) {
  const key = process.env.RESEND_API_KEY;
  const to = (process.env.ORDER_ALERT_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!key || !to.length) return;
  const site = process.env.URL ?? "https://www.plymall.in";
  const text = [
    `New free 3D design request from ${r.name}`,
    "",
    `Phone: +91 ${r.phone}`,
    r.address ? `Address: ${r.address}` : "",
    `Carpet area: ${r.area ? `${r.area} sq ft` : "not given"}`,
    r.type ? `Property: ${r.type}` : "",
    `Floor plan: ${r.hasPlan ? "uploaded" : "not uploaded"}`,
    r.notes ? `Notes: ${r.notes}` : "",
    "",
    `Open in admin: ${site}/admin/design-requests`,
  ].filter((l) => l !== "").join("\n");
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.ORDER_ALERT_FROM || "PlyMall Orders <onboarding@resend.dev>",
        to,
        subject: `🏠 Free 3D design request, ${r.name}`,
        text,
        html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${esc(text)}</pre>`,
      }),
    });
  } catch {
    // An email problem must never lose the lead; it is already saved.
  }
}
