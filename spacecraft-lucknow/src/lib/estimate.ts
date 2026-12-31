/**
 * Interior cost calculator: rates, defaults and the price formula.
 * Pure code (no database), so the browser and the server price a line the same way.
 *
 * Per line:  material + hardware + carpenter = cost;  cost × margin% = margin;  cost + margin = price.
 * Customers only ever see the price. The breakup is for admin.
 */

export type MaterialGroup = "board" | "finish" | "liner" | "door";

export type Material = {
  key: string;
  name: string;
  group: MaterialGroup;
  /** Area of one sheet / unit in sq ft (an 8×4 sheet is 32). */
  sheetSqft: number;
  /** Standard market price of one sheet / unit in ₹, used when no site product is linked or it has no price. */
  marketPrice: number;
  /** A PlyMall product size (variant) whose live price is used instead. */
  variantId?: string | null;
};

export type ItemType = {
  key: string;
  name: string;
  /** "wh": width × height (sq ft).  "wl": width × length (sq ft, for beds).  "len": running feet. */
  dims: "wh" | "wl" | "len";
  hint: string;
  defaultBoard: string;
  defaultFinish: string;
  /** Sq ft of board, finish and liner used per unit (sq ft or running ft) of the item. 0 = not used. */
  boardFactor: number;
  finishFactor: number;
  linerFactor: number;
  /** Ready-made door (flush door) per unit, and which material it is. */
  doorFactor: number;
  doorKey?: string;
  /** ₹ per unit: glue, edge band, screws, nails. */
  consumables: number;
  /** ₹ per unit and ₹ per piece for hinges, channels, handles, locks. */
  hardware: number;
  hardwareFixed: number;
  /** Carpenter labour: ₹ per unit and ₹ per piece. */
  carpenter: number;
  carpenterFixed: number;
  active: boolean;
};

export type EstimateConfig = { marginPct: number; linerKey: string; materials: Material[]; items: ItemType[] };

/** A material with its price per sq ft worked out (site price when linked and priced, otherwise market price). */
export type PricedMaterial = Material & { sheetPrice: number; perSqft: number; source: "site" | "market"; siteName?: string };

export type LineInput = { item: string; w: number; h: number; qty: number; board?: string; finish?: string; label?: string };

export type MaterialUse = { key: string; name: string; sqft: number; sheets: number; perSqft: number; amount: number; source: "site" | "market" };

export type PricedLine = {
  input: LineInput;
  itemName: string;
  unit: "sq ft" | "running ft";
  size: string;
  /** Area or running feet of all pieces together. */
  quantity: number;
  boardName: string;
  finishName: string;
  materials: MaterialUse[];
  material: number;
  hardware: number;
  carpenter: number;
  cost: number;
  margin: number;
  price: number;
};

export type EstimateTotals = { material: number; hardware: number; carpenter: number; cost: number; margin: number; price: number };

const r = (n: number) => Math.round(n);
const fmtFt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, ""));

export const unitOf = (t: ItemType) => (t.dims === "len" ? "running ft" : "sq ft") as PricedLine["unit"];

/** Area (or running feet) of one piece. */
export function pieceQuantity(t: ItemType, w: number, h: number) {
  return t.dims === "len" ? w : w * h;
}

export function priceLine(cfg: { marginPct: number; linerKey: string; items: ItemType[] }, mats: Map<string, PricedMaterial>, input: LineInput): PricedLine | null {
  const t = cfg.items.find((i) => i.key === input.item && i.active);
  if (!t) return null;
  const qty = Math.max(1, Math.min(100, Math.round(input.qty || 1)));
  const w = Math.max(0, Math.min(200, input.w || 0));
  const h = t.dims === "len" ? 0 : Math.max(0, Math.min(200, input.h || 0));
  const per = pieceQuantity(t, w, h);
  if (!(per > 0)) return null;
  const quantity = per * qty;

  const board = t.boardFactor > 0 ? mats.get(input.board || t.defaultBoard) ?? mats.get(t.defaultBoard) : undefined;
  const finish = t.finishFactor > 0 ? mats.get(input.finish || t.defaultFinish) ?? mats.get(t.defaultFinish) : undefined;
  const liner = t.linerFactor > 0 ? mats.get(cfg.linerKey) : undefined;
  const door = t.doorFactor > 0 && t.doorKey ? mats.get(t.doorKey) : undefined;

  const materials: MaterialUse[] = [];
  const addMaterial = (m: PricedMaterial | undefined, factor: number) => {
    if (!m || !(factor > 0)) return;
    const sqft = quantity * factor;
    materials.push({ key: m.key, name: m.name, sqft: r(sqft), sheets: Math.ceil(sqft / m.sheetSqft), perSqft: m.perSqft, amount: r(sqft * m.perSqft), source: m.source });
  };
  addMaterial(board, t.boardFactor);
  addMaterial(door, t.doorFactor);
  addMaterial(finish, t.finishFactor);
  addMaterial(liner, t.linerFactor);
  const consumables = r(quantity * t.consumables);
  if (consumables > 0)
    materials.push({ key: "consumables", name: "Glue, edge band, screws & nails", sqft: 0, sheets: 0, perSqft: t.consumables, amount: consumables, source: "market" });

  const material = materials.reduce((s, m) => s + m.amount, 0);
  const hardware = r(quantity * t.hardware + qty * t.hardwareFixed);
  const carpenter = r(quantity * t.carpenter + qty * t.carpenterFixed);
  const cost = material + hardware + carpenter;
  const margin = r((cost * cfg.marginPct) / 100);
  const size = t.dims === "len" ? `${fmtFt(w)} ft` : `${fmtFt(w)} × ${fmtFt(h)} ft`;
  return {
    input: { item: t.key, w, h, qty, board: board?.key, finish: finish?.key, label: input.label?.slice(0, 60) || undefined },
    itemName: t.name,
    unit: unitOf(t),
    size,
    quantity: Math.round(quantity * 100) / 100,
    boardName: board?.name ?? door?.name ?? "",
    finishName: finish?.name ?? "",
    materials,
    material,
    hardware,
    carpenter,
    cost,
    margin,
    price: cost + margin,
  };
}

export function totalsOf(lines: PricedLine[]): EstimateTotals {
  const t = { material: 0, hardware: 0, carpenter: 0, cost: 0, margin: 0, price: 0 };
  for (const l of lines) {
    t.material += l.material;
    t.hardware += l.hardware;
    t.carpenter += l.carpenter;
    t.cost += l.cost;
    t.margin += l.margin;
    t.price += l.price;
  }
  return t;
}

/** Works out price per sq ft for every material. `sitePrices` maps a variant id to its live ₹ price and product name. */
export function priceMaterials(materials: Material[], sitePrices: Map<string, { price: number; name: string }>) {
  const out = new Map<string, PricedMaterial>();
  for (const m of materials) {
    const site = m.variantId ? sitePrices.get(m.variantId) : undefined;
    const sheetPrice = site?.price ?? m.marketPrice;
    const sqft = m.sheetSqft > 0 ? m.sheetSqft : 1;
    out.set(m.key, { ...m, sheetPrice, perSqft: sheetPrice / sqft, source: site ? "site" : "market", siteName: site?.name });
  }
  return out;
}

// ───────────── what the customer's browser gets ─────────────

/**
 * Price-only rates for the customer calculator: for each item and board/finish choice,
 * one all-in rate per unit and one all-in amount per piece (margin included).
 * Material, hardware, carpenter and margin are never sent separately.
 */
export type PublicRates = {
  items: { key: string; name: string; dims: ItemType["dims"]; hint: string; unit: string; boards: string[]; finishes: string[]; defaultBoard: string; defaultFinish: string }[];
  boards: { key: string; name: string }[];
  finishes: { key: string; name: string }[];
  /** rate[item|board|finish] = [₹ per unit, ₹ per piece] */
  rate: Record<string, [number, number]>;
};

export function publicRates(cfg: EstimateConfig, mats: Map<string, PricedMaterial>): PublicRates {
  const boards = cfg.materials.filter((m) => m.group === "board");
  const finishes = cfg.materials.filter((m) => m.group === "finish");
  const rate: PublicRates["rate"] = {};
  const items: PublicRates["items"] = [];
  for (const t of cfg.items.filter((i) => i.active)) {
    const bs = t.boardFactor > 0 ? boards.map((b) => b.key) : [""];
    const fs = t.finishFactor > 0 ? finishes.map((f) => f.key) : [""];
    for (const b of bs)
      for (const f of fs) {
        // Price of 1 unit with 1 piece, and of 2 units with 1 piece: the difference is the per-unit rate.
        const one = priceExact(cfg, mats, t, 1, b, f);
        const two = priceExact(cfg, mats, t, 2, b, f);
        rate[`${t.key}|${b}|${f}`] = [two - one, 2 * one - two];
      }
    items.push({
      key: t.key,
      name: t.name,
      dims: t.dims,
      hint: t.hint,
      unit: unitOf(t),
      boards: bs.filter(Boolean),
      finishes: fs.filter(Boolean),
      defaultBoard: t.boardFactor > 0 ? t.defaultBoard : "",
      defaultFinish: t.finishFactor > 0 ? t.defaultFinish : "",
    });
  }
  return { items, boards: boards.map(({ key, name }) => ({ key, name })), finishes: finishes.map(({ key, name }) => ({ key, name })), rate };
}

/** Unrounded price of one piece of `quantity` units (used to derive the public rates). */
function priceExact(cfg: EstimateConfig, mats: Map<string, PricedMaterial>, t: ItemType, quantity: number, b: string, f: string) {
  const ps = (k: string | undefined) => (k ? mats.get(k)?.perSqft ?? 0 : 0);
  const perUnit =
    t.boardFactor * ps(b || t.defaultBoard) +
    t.finishFactor * ps(f || t.defaultFinish) +
    t.linerFactor * ps(cfg.linerKey) +
    t.doorFactor * ps(t.doorKey) +
    t.consumables +
    t.hardware +
    t.carpenter;
  const cost = quantity * perUnit + t.hardwareFixed + t.carpenterFixed;
  return cost * (1 + cfg.marginPct / 100);
}

/** The customer's live estimate in the browser (the saved estimate is re-priced on the server). */
export function quickPrice(rates: PublicRates, line: LineInput) {
  const t = rates.items.find((i) => i.key === line.item);
  if (!t) return 0;
  const per = t.dims === "len" ? line.w : line.w * line.h;
  if (!(per > 0)) return 0;
  const key = `${t.key}|${t.boards.length ? line.board || t.defaultBoard : ""}|${t.finishes.length ? line.finish || t.defaultFinish : ""}`;
  const [u, p] = rates.rate[key] ?? [0, 0];
  const qty = Math.max(1, Math.round(line.qty || 1));
  return Math.round(qty * (per * u + p));
}

// ───────────── defaults ─────────────

/**
 * Starting rates. Linked sizes use the live PlyMall price. Every "marketPrice" and every
 * factor / labour rate is a standard starting assumption for Lucknow and should be checked
 * and changed in admin (Estimates → Rates).
 */
export const DEFAULT_CONFIG: EstimateConfig = {
  marginPct: 25,
  linerKey: "liner",
  materials: [
    { key: "mr18", name: "MR plywood 18 mm (Century Sainik)", group: "board", sheetSqft: 32, marketPrice: 4500, variantId: "4a361fef-dd3a-4a14-ad99-239b9cb819cd" },
    { key: "bwp18", name: "BWP plywood 18 mm (waterproof)", group: "board", sheetSqft: 32, marketPrice: 5600, variantId: null },
    { key: "bwp9", name: "BWP plywood 9 mm (Greenply Ecotec 710)", group: "board", sheetSqft: 32, marketPrice: 2480, variantId: "b09530f6-e555-46b3-a92b-4db1e9b0e293" },
    { key: "lam", name: "Laminate 0.8 mm (Asian)", group: "finish", sheetSqft: 32, marketPrice: 950, variantId: "43b7b883-0cea-45c5-812a-18de1d2f643f" },
    { key: "asa", name: "PVC ASA sheet 1 mm (Realta)", group: "finish", sheetSqft: 32, marketPrice: 1950, variantId: "22ad9d10-0f17-433b-82a6-25c52f7d1bc5" },
    { key: "acrylic", name: "Acrylic laminate (high gloss)", group: "finish", sheetSqft: 32, marketPrice: 4000, variantId: null },
    { key: "liner", name: "Liner laminate (Asian)", group: "liner", sheetSqft: 32, marketPrice: 499, variantId: "4cd332c7-3847-46f2-90da-ec2cdf9f08e4" },
    { key: "flush30", name: "Flush door 30 mm", group: "door", sheetSqft: 1, marketPrice: 120, variantId: null },
  ],
  items: [
    { key: "wardrobe", name: "Wardrobe", dims: "wh", hint: "Width × height of the front, about 2 ft deep", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.6, finishFactor: 1.05, linerFactor: 2.4, doorFactor: 0, consumables: 20, hardware: 55, hardwareFixed: 0, carpenter: 180, carpenterFixed: 0, active: true },
    { key: "kitchen", name: "Modular kitchen", dims: "len", hint: "Running feet of counter (base and wall cabinets)", defaultBoard: "bwp18", defaultFinish: "lam", boardFactor: 14, finishFactor: 5.5, linerFactor: 10, doorFactor: 0, consumables: 60, hardware: 900, hardwareFixed: 0, carpenter: 650, carpenterFixed: 0, active: true },
    { key: "wall-panel", name: "Wall panelling", dims: "wh", hint: "Width × height of the wall area", defaultBoard: "bwp9", defaultFinish: "lam", boardFactor: 1.05, finishFactor: 1.1, linerFactor: 0, doorFactor: 0, consumables: 15, hardware: 0, hardwareFixed: 0, carpenter: 70, carpenterFixed: 0, active: true },
    { key: "flush-door", name: "Flush door", dims: "wh", hint: "Width × height of one door, laminate both sides, with fitting and hardware", defaultBoard: "", defaultFinish: "lam", boardFactor: 0, finishFactor: 2.1, linerFactor: 0, doorFactor: 1, doorKey: "flush30", consumables: 10, hardware: 0, hardwareFixed: 1400, carpenter: 0, carpenterFixed: 700, active: true },
    { key: "bed", name: "Bed with storage", dims: "wl", hint: "Width × length of the bed (king size is about 6.5 × 6.5 ft)", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 0.9, linerFactor: 1.6, doorFactor: 0, consumables: 15, hardware: 0, hardwareFixed: 1800, carpenter: 120, carpenterFixed: 0, active: true },
    { key: "study", name: "Study table / unit", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 1.8, finishFactor: 1.1, linerFactor: 1.2, doorFactor: 0, consumables: 15, hardware: 45, hardwareFixed: 0, carpenter: 180, carpenterFixed: 0, active: true },
    { key: "console", name: "Console / TV unit", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2, finishFactor: 1.2, linerFactor: 1.2, doorFactor: 0, consumables: 15, hardware: 50, hardwareFixed: 0, carpenter: 200, carpenterFixed: 0, active: true },
    { key: "mandir", name: "Mandir", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.4, finishFactor: 1.4, linerFactor: 1, doorFactor: 0, consumables: 20, hardware: 40, hardwareFixed: 0, carpenter: 250, carpenterFixed: 0, active: true },
    { key: "crockery", name: "Crockery unit", dims: "wh", hint: "Width × height of the front (glass not included)", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 1.1, linerFactor: 2, doorFactor: 0, consumables: 20, hardware: 55, hardwareFixed: 0, carpenter: 190, carpenterFixed: 0, active: true },
    { key: "shoe-rack", name: "Shoe rack", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 1.05, linerFactor: 2, doorFactor: 0, consumables: 15, hardware: 45, hardwareFixed: 0, carpenter: 160, carpenterFixed: 0, active: true },
  ],
};

export const ESTIMATE_NOTES = [
  "This is an approximate estimate based on the sizes and materials you chose and current material prices.",
  "The actual estimate is made after a site visit and exact measurement. Design changes, glass, lights, appliances, kitchen baskets and civil work are not included unless listed.",
];
