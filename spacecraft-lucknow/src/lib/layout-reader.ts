import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { adminDb } from "@/lib/supabase";
import type { ItemType } from "@/lib/estimate";
import { BUCKET } from "@/lib/estimate-server";

/**
 * Reads furniture sizes written on an uploaded layout / floor plan (image or PDF) with Claude.
 * Works only when ANTHROPIC_API_KEY is set, and at most DAILY_LAYOUT_LIMIT times a day.
 */

export const DAILY_LAYOUT_LIMIT = 20;
export const layoutReaderOn = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

const COUNTER_KEY = "layout-reads";

/** Counts one read for today (India time) and refuses past the daily limit. */
async function spendOneRead() {
  const db = adminDb();
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { data } = await db.from("site_settings").select("value").eq("key", COUNTER_KEY).maybeSingle();
  const [day, n] = (data?.value ?? "").split(":");
  const used = day === today ? Number(n) || 0 : 0;
  if (used >= DAILY_LAYOUT_LIMIT) return false;
  await db.from("site_settings").upsert({ key: COUNTER_KEY, value: `${today}:${used + 1}`, updated_at: new Date().toISOString() });
  return true;
}

export type LayoutItem = { item: string; label: string; w: number; h: number; qty: number };
export type LayoutResult = { found: LayoutItem[]; note: string } | { error: string };

const MEDIA: Record<string, "image/jpeg" | "image/png" | "image/webp"> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function readLayout(path: string, items: ItemType[]): Promise<LayoutResult> {
  if (!layoutReaderOn()) return { error: "off" };
  if (!(await spendOneRead())) return { error: "Too many layouts were read today. Please enter the sizes yourself." };

  const { data: file } = await adminDb().storage.from(BUCKET).download(path);
  if (!file) return { error: "The layout could not be opened. Please enter the sizes yourself." };
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const ext = path.split(".").pop() ?? "";
  const fileBlock: Anthropic.ContentBlockParam =
    ext === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: MEDIA[ext] ?? "image/jpeg", data } };

  const active = items.filter((i) => i.active);
  const keys = active.map((i) => i.key);
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["items", "note"],
    properties: {
      note: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["item", "label", "width_ft", "height_ft", "qty"],
          properties: {
            item: { type: "string", enum: keys },
            label: { type: "string" },
            width_ft: { type: "number" },
            height_ft: { type: "number" },
            qty: { type: "integer" },
          },
        },
      },
    },
  } as const;

  const guide = active.map((i) => `- ${i.key}: ${i.name}. ${i.dims === "len" ? "width_ft = running feet of counter, height_ft = 0" : i.dims === "wl" ? "width_ft × height_ft = width × length of the bed" : "width_ft × height_ft = width × height of the front"} (${i.hint})`).join("\n");

  try {
    const client = new Anthropic();
    const res = await client.messages.parse({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      output_config: { effort: "medium", format: jsonSchemaOutputFormat(schema) },
      messages: [
        {
          role: "user",
          content: [
            fileBlock,
            {
              type: "text",
              text:
                `This is a customer's interior layout or floor plan for an interior carpentry estimate in India.\n` +
                `List only the carpentry items whose size is written or clearly marked on the drawing. Item types:\n${guide}\n\n` +
                `Rules: convert every size to feet (1 ft = 12 in = 304.8 mm). Use only sizes shown on the drawing; never guess a size that is not written. ` +
                `If a height is not shown for a wardrobe use 7, for a kitchen use 0, and say so in note. Use label for the room or a short description (for example "Master bedroom"). ` +
                `If no sizes can be read, return an empty items list and explain why in note. Keep note under 300 characters.`,
            },
          ],
        },
      ],
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) return { error: "The layout could not be read. Please enter the sizes yourself." };
    const out = res.parsed_output as { note: string; items: { item: string; label: string; width_ft: number; height_ft: number; qty: number }[] };
    const found = out.items
      .filter((i) => keys.includes(i.item) && i.width_ft > 0 && i.width_ft <= 200 && i.height_ft >= 0 && i.height_ft <= 200)
      .slice(0, 30)
      .map((i) => ({ item: i.item, label: String(i.label ?? "").slice(0, 60), w: Math.round(i.width_ft * 100) / 100, h: Math.round(i.height_ft * 100) / 100, qty: Math.max(1, Math.min(50, i.qty || 1)) }));
    return { found, note: String(out.note ?? "").slice(0, 300) };
  } catch (err) {
    console.error("layout reader", err);
    return { error: "The layout could not be read just now. Please enter the sizes yourself." };
  }
}
