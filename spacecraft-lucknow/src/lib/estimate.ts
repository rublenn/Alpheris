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

/**
 * One hardware / accessory in an item, counted from its size:
 * count = round up (units × perUnit + pieces × perPiece). Price is the live PlyMall price
 * when a product size is linked and priced, otherwise the market price typed in admin.
 * fromUnits: only added when one piece is at least this big (e.g. a bottle pull-out from 8 running ft).
 */
export type HardwareRule = { name: string; perUnit: number; perPiece: number; price: number; variantId?: string | null; fromUnits?: number };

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
  /** Listed hardware and accessories (admin only; customers see only the total). */
  hardwareList?: HardwareRule[];
  /** ₹ per unit and ₹ per piece for any other hardware and fittings not in the list. */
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

export type HardwareItem = { name: string; count: number; price: number; amount: number; source: "site" | "market" | "edited" };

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
  hardwareItems: HardwareItem[];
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

export const OTHER_HARDWARE = "Other hardware & fittings";

export function priceLine(
  cfg: { marginPct: number; linerKey: string; items: ItemType[] },
  mats: Map<string, PricedMaterial>,
  input: LineInput,
  hwPrices: Map<string, { price: number; name: string }> = new Map(),
): PricedLine | null {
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
  const hardwareItems: HardwareItem[] = [];
  for (const h of t.hardwareList ?? []) {
    if (h.fromUnits && per < h.fromUnits) continue;
    const count = Math.ceil(quantity * (h.perUnit || 0) + qty * (h.perPiece || 0) - 1e-9);
    if (!(count > 0)) continue;
    const site = h.variantId ? hwPrices.get(h.variantId) : undefined;
    const price = site?.price ?? h.price;
    hardwareItems.push({ name: h.name, count, price, amount: r(count * price), source: site ? "site" : "market" });
  }
  const other = r(quantity * t.hardware + qty * t.hardwareFixed);
  if (other > 0) hardwareItems.push({ name: OTHER_HARDWARE, count: 1, price: other, amount: other, source: "market" });
  const hardware = hardwareItems.reduce((sum, h) => sum + h.amount, 0);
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
    hardwareItems,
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
 * The item list for the calculator form: names, how each is measured and the material choices.
 * No rates: prices are worked out on the server and shown only after the customer gives their details.
 */
export type Catalog = {
  items: { key: string; name: string; dims: ItemType["dims"]; hint: string; boards: string[]; finishes: string[]; defaultBoard: string; defaultFinish: string }[];
  boards: { key: string; name: string }[];
  finishes: { key: string; name: string }[];
};

export function publicCatalog(cfg: EstimateConfig): Catalog {
  const boards = cfg.materials.filter((m) => m.group === "board");
  const finishes = cfg.materials.filter((m) => m.group === "finish");
  return {
    items: cfg.items
      .filter((i) => i.active)
      .map((t) => ({
        key: t.key,
        name: t.name,
        dims: t.dims,
        hint: t.hint,
        boards: t.boardFactor > 0 ? boards.map((b) => b.key) : [],
        finishes: t.finishFactor > 0 ? finishes.map((f) => f.key) : [],
        defaultBoard: t.boardFactor > 0 ? t.defaultBoard : "",
        defaultFinish: t.finishFactor > 0 ? t.defaultFinish : "",
      })),
    boards: boards.map(({ key, name }) => ({ key, name })),
    finishes: finishes.map(({ key, name }) => ({ key, name })),
  };
}

/** True when a line has the sizes its item needs. */
export function lineComplete(dims: ItemType["dims"] | undefined, l: Pick<LineInput, "w" | "h">) {
  return !!dims && l.w > 0 && (dims === "len" || l.h > 0);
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
    { key: "wardrobe", name: "Wardrobe", dims: "wh", hint: "Width × height of the front, about 2 ft deep", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.6, finishFactor: 1.05, linerFactor: 2.4, doorFactor: 0, consumables: 20, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.3, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.07, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }, { name: "Drawer channel 18\" (pair)", perUnit: 0.04, perPiece: 0, price: 250 }, { name: "Wardrobe lock", perUnit: 0, perPiece: 1, price: 150 }], hardware: 23, hardwareFixed: 0, carpenter: 180, carpenterFixed: 0, active: true },
    { key: "kitchen", name: "Modular kitchen", dims: "len", hint: "Running feet of counter (base and wall cabinets)", defaultBoard: "bwp18", defaultFinish: "lam", boardFactor: 14, finishFactor: 5.5, linerFactor: 10, doorFactor: 0, consumables: 60, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 2, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.7, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }, { name: "Drawer channel 18\" (pair)", perUnit: 0.3, perPiece: 0, price: 250 }], hardware: 660, hardwareFixed: 0, carpenter: 650, carpenterFixed: 0, active: true },
    { key: "wall-panel", name: "Wall panelling", dims: "wh", hint: "Width × height of the wall area", defaultBoard: "bwp9", defaultFinish: "lam", boardFactor: 1.05, finishFactor: 1.1, linerFactor: 0, doorFactor: 0, consumables: 15, hardwareList: [], hardware: 0, hardwareFixed: 0, carpenter: 70, carpenterFixed: 0, active: true },
    { key: "flush-door", name: "Flush door", dims: "wh", hint: "Width × height of one door, laminate both sides, with fitting and hardware", defaultBoard: "", defaultFinish: "lam", boardFactor: 0, finishFactor: 2.1, linerFactor: 0, doorFactor: 1, doorKey: "flush30", consumables: 10, hardwareList: [{ name: "Mortise lock body (Ceat 70 mm)", perUnit: 0, perPiece: 1, price: 390, variantId: "5d3f2c18-f629-47e2-a32b-847594c5a634" }, { name: "Mortise handle set", perUnit: 0, perPiece: 1, price: 450 }, { name: "Butt hinge 4\"", perUnit: 0, perPiece: 3, price: 80 }, { name: "Tower bolt", perUnit: 0, perPiece: 1, price: 120 }, { name: "Door stopper (round SS)", perUnit: 0, perPiece: 1, price: 46, variantId: "2fc41db2-969d-4157-9c6b-426a66ce2b7c" }], hardware: 0, hardwareFixed: 150, carpenter: 0, carpenterFixed: 700, active: true },
    { key: "bed", name: "Bed with storage", dims: "wl", hint: "Width × length of the bed (king size is about 6.5 × 6.5 ft)", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 0.9, linerFactor: 1.6, doorFactor: 0, consumables: 15, hardwareList: [{ name: "Bed hydraulic lift (pair)", perUnit: 0, perPiece: 1, price: 1600 }], hardware: 0, hardwareFixed: 200, carpenter: 120, carpenterFixed: 0, active: true },
    { key: "study", name: "Study table / unit", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 1.8, finishFactor: 1.1, linerFactor: 1.2, doorFactor: 0, consumables: 15, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.15, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.1, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }, { name: "Drawer channel 18\" (pair)", perUnit: 0.05, perPiece: 0, price: 250 }], hardware: 20, hardwareFixed: 0, carpenter: 180, carpenterFixed: 0, active: true },
    { key: "console", name: "Console / TV unit", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2, finishFactor: 1.2, linerFactor: 1.2, doorFactor: 0, consumables: 15, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.2, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.1, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }, { name: "Drawer channel 18\" (pair)", perUnit: 0.08, perPiece: 0, price: 250 }], hardware: 18, hardwareFixed: 0, carpenter: 200, carpenterFixed: 0, active: true },
    { key: "mandir", name: "Mandir", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.4, finishFactor: 1.4, linerFactor: 1, doorFactor: 0, consumables: 20, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.2, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.1, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }], hardware: 20, hardwareFixed: 0, carpenter: 250, carpenterFixed: 0, active: true },
    { key: "crockery", name: "Crockery unit", dims: "wh", hint: "Width × height of the front (glass not included)", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 1.1, linerFactor: 2, doorFactor: 0, consumables: 20, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.3, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.08, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }, { name: "Drawer channel 18\" (pair)", perUnit: 0.04, perPiece: 0, price: 250 }], hardware: 20, hardwareFixed: 0, carpenter: 190, carpenterFixed: 0, active: true },
    { key: "shoe-rack", name: "Shoe rack", dims: "wh", hint: "Width × height of the front", defaultBoard: "mr18", defaultFinish: "lam", boardFactor: 2.2, finishFactor: 1.05, linerFactor: 2, doorFactor: 0, consumables: 15, hardwareList: [{ name: "Concealed hinge (0°/8°/15°)", perUnit: 0.3, perPiece: 0, price: 48, variantId: "9c375a99-5ddc-4b31-ab7f-4689ae302a4f" }, { name: "Cabinet handle (V profile 4\")", perUnit: 0.08, perPiece: 0, price: 98, variantId: "8f7a1cf3-9964-4815-9f9c-f96210ad64e2" }], hardware: 20, hardwareFixed: 0, carpenter: 160, carpenterFixed: 0, active: true },
  ],
};

export const ESTIMATE_NOTES = [
  "This is an approximate estimate based on the sizes and materials you chose and current material prices.",
  "The actual estimate is made after a site visit and exact measurement. Modular kitchens include standard baskets, a bottle pull-out and a cutlery basket as suited to the size. Design changes, glass, lights, appliances and civil work are not included unless listed.",
];

/** Hardware rates before the itemised list existed, per default item: [₹/unit, ₹/piece]. */
const OLD_HARDWARE: Record<string, [number, number]> = { "wardrobe": [55, 0], "kitchen": [900, 0], "study": [45, 0], "console": [50, 0], "mandir": [40, 0], "crockery": [55, 0], "shoe-rack": [45, 0], "bed": [0, 1800], "flush-door": [0, 1400], "wall-panel": [0, 0] };

/**
 * Rate lists saved before hardware was itemised: items still on the old default rate get the
 * default list (and the smaller "other" rate that goes with it); items the owner changed keep their rate.
 */
export function withHardwareLists(cfg: EstimateConfig): EstimateConfig {
  return {
    ...cfg,
    items: cfg.items.map((t) => {
      if (Array.isArray(t.hardwareList)) return t;
      // Set while the live site still ran the old code: the total sat in hardwareFixed, the list waited here.
      const next = t as ItemType & { hardwareListNext?: HardwareRule[]; hardwareFixedNext?: number };
      if (Array.isArray(next.hardwareListNext)) {
        const { hardwareListNext, hardwareFixedNext, ...rest } = next;
        return { ...rest, hardwareList: hardwareListNext, hardwareFixed: hardwareFixedNext ?? 0 };
      }
      const d = DEFAULT_CONFIG.items.find((x) => x.key === t.key);
      const was = OLD_HARDWARE[t.key];
      if (d && was && t.hardware === was[0] && t.hardwareFixed === was[1])
        return { ...t, hardwareList: d.hardwareList, hardware: d.hardware, hardwareFixed: d.hardwareFixed };
      return { ...t, hardwareList: [] };
    }),
  };
}

/** Hardware rows of a saved line (lines saved before the itemised list have one total row). */
export function hardwareRows(l: PricedLine): HardwareItem[] {
  if (Array.isArray(l.hardwareItems)) return l.hardwareItems;
  return l.hardware > 0 ? [{ name: "Hardware & accessories", count: 1, price: l.hardware, amount: l.hardware, source: "market" }] : [];
}

/** A saved line with its hardware replaced by admin-edited rows; material and carpenter stay as they were. */
export function reviseHardware(l: PricedLine, rows: { name: string; count: number; price: number }[], marginPct: number): PricedLine {
  const hardwareItems: HardwareItem[] = rows
    .filter((h) => h.name && h.count > 0)
    .map((h) => ({ name: h.name, count: h.count, price: h.price, amount: r(h.count * h.price), source: "edited" }));
  const hardware = hardwareItems.reduce((sum, h) => sum + h.amount, 0);
  const cost = l.material + hardware + l.carpenter;
  const margin = r((cost * marginPct) / 100);
  return { ...l, hardwareItems, hardware, cost, margin, price: cost + margin };
}
