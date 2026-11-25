import type { Size } from './types';

export interface PackItem {
  id: string;
  width: number;
  height: number;
  /** Whether the packer may turn this item 90 degrees. */
  canRotate: boolean;
}

export interface PackOptions {
  /** Empty pixels left between neighbouring items. */
  padding: number;
  /** Item coordinates are multiples of this many pixels. */
  align: number;
}

export interface Placement {
  x: number;
  y: number;
  /** Size as placed: swapped relative to the item when rotated. */
  width: number;
  height: number;
  rotated: boolean;
}

export interface PackResult extends Size {
  placements: Map<string, Placement>;
}

const ceilTo = (v: number, a: number) => Math.ceil(v / a) * a;

/** An item grown by the padding and rounded up to the alignment grid. */
interface Cell {
  item: PackItem;
  w: number;
  h: number;
}

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Attempt extends Size {
  placed: { cell: Cell; x: number; y: number; rotated: boolean }[];
}

/**
 * MaxRects packing into a strip of fixed width and unlimited height.
 * `bottomLeft` picks the lowest position; otherwise the tightest horizontal fit.
 * Returns null when an item is wider than the strip.
 */
function packStrip(cells: Cell[], stripW: number, bottomLeft: boolean, rotate: boolean): Attempt | null {
  let free: FreeRect[] = [{ x: 0, y: 0, w: stripW, h: Infinity }];
  const placed: Attempt['placed'] = [];
  let width = 0;
  let height = 0;

  for (const cell of cells) {
    let best: { x: number; y: number; w: number; h: number; rotated: boolean; a: number; b: number } | null = null;
    const turns = rotate && cell.item.canRotate && cell.w !== cell.h ? [false, true] : [false];
    for (const f of free)
      for (const rotated of turns) {
        const w = rotated ? cell.h : cell.w;
        const h = rotated ? cell.w : cell.h;
        if (w > f.w || h > f.h) continue;
        const a = bottomLeft ? f.y + h : f.w - w;
        const b = bottomLeft ? f.x : f.y + h;
        if (!best || a < best.a || (a === best.a && b < best.b)) best = { x: f.x, y: f.y, w, h, rotated, a, b };
      }
    if (!best) return null;
    const n = best;
    placed.push({ cell, x: n.x, y: n.y, rotated: n.rotated });
    // Bounds use the real item size, so trailing padding does not count.
    width = Math.max(width, n.x + (n.rotated ? cell.item.height : cell.item.width));
    height = Math.max(height, n.y + (n.rotated ? cell.item.width : cell.item.height));

    // Split every free rectangle the new item cuts into.
    const next: FreeRect[] = [];
    for (const f of free) {
      if (n.x >= f.x + f.w || n.x + n.w <= f.x || n.y >= f.y + f.h || n.y + n.h <= f.y) {
        next.push(f);
        continue;
      }
      if (n.x > f.x) next.push({ x: f.x, y: f.y, w: n.x - f.x, h: f.h });
      if (n.x + n.w < f.x + f.w) next.push({ x: n.x + n.w, y: f.y, w: f.x + f.w - (n.x + n.w), h: f.h });
      if (n.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: n.y - f.y });
      if (n.y + n.h < f.y + f.h) next.push({ x: f.x, y: n.y + n.h, w: f.w, h: f.y + f.h - (n.y + n.h) });
    }
    // Drop free rectangles that sit entirely inside another.
    free = next.filter(
      (a, i) => !next.some((b, j) => i !== j && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || !(a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h))),
    );
  }
  return { width, height, placed };
}

const ORDERS: ((a: Cell, b: Cell) => number)[] = [
  (a, b) => b.h - a.h || b.w - a.w,
  (a, b) => b.w - a.w || b.h - a.h,
  (a, b) => b.w * b.h - a.w * a.h,
  (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || Math.min(b.w, b.h) - Math.min(a.w, a.h),
];

/** Areas within this fraction of each other count as equally good. */
const AREA_TOLERANCE = 0.005;

/**
 * A clearly smaller area wins. Between results of about the same area, prefer
 * fewer rotated items (rotation costs work downstream), then the smaller area,
 * then the smaller longest side.
 */
function isBetter(t: Attempt, best: Attempt): boolean {
  const a = t.width * t.height;
  const b = best.width * best.height;
  if (a < b * (1 - AREA_TOLERANCE)) return true;
  if (a > b * (1 + AREA_TOLERANCE)) return false;
  const ra = t.placed.filter((p) => p.rotated).length;
  const rb = best.placed.filter((p) => p.rotated).length;
  if (ra !== rb) return ra < rb;
  if (a !== b) return a < b;
  return Math.max(t.width, t.height) < Math.max(best.width, best.height);
}

/**
 * Pack items into the smallest bounding rectangle found.
 *
 * There is no fixed bin: a range of strip widths is tried, each with several
 * item orders and two placement rules, and the best result by `isBetter` wins.
 * The search is deterministic.
 */
export function pack(items: PackItem[], options: PackOptions): PackResult {
  const align = Math.max(1, Math.round(options.align));
  const padding = Math.max(0, Math.round(options.padding));
  if (!items.length) return { width: 0, height: 0, placements: new Map() };

  const cells: Cell[] = items.map((item) => ({ item, w: ceilTo(item.width + padding, align), h: ceilTo(item.height + padding, align) }));

  // Search once with rotation and once without: the placement rules rotate
  // freely, so an unrotated layout of equal quality would otherwise never be seen.
  const passes = cells.some((c) => c.item.canRotate && c.w !== c.h) ? [false, true] : [false];
  const sorted = ORDERS.map((order) => [...cells].sort(order));
  const area = cells.reduce((n, c) => n + c.w * c.h, 0);
  const ideal = Math.sqrt(area);
  // Keep the work bounded for large item counts; near-square strips are tried first.
  const perPass = Math.max(24, Math.min(1600, Math.floor(150000 / (cells.length * cells.length)))) / passes.length;

  let best: Attempt | null = null;
  for (const rotate of passes) {
    // Narrowest strip every item fits in, and the width of a single row.
    const lo = Math.max(...cells.map((c) => (rotate && c.item.canRotate ? Math.min(c.w, c.h) : c.w)));
    const hi = Math.max(lo, cells.reduce((n, c) => n + c.w, 0));

    const widths = new Set<number>([lo, hi]);
    for (let i = 0; i <= 48; i++) widths.add(ceilTo(lo * Math.pow(hi / lo, i / 48), align));
    // Row widths that end exactly on an item boundary often pack perfectly.
    for (const order of [sorted[0], sorted[1]]) {
      let sum = 0;
      for (const c of order) widths.add((sum += c.w));
      sum = 0;
      if (rotate) for (const c of order) widths.add((sum += c.item.canRotate ? c.h : c.w));
    }
    const candidates = [...widths].filter((w) => w >= lo && w <= hi).sort((a, b) => Math.abs(Math.log(a / ideal)) - Math.abs(Math.log(b / ideal)));

    let budget = perPass;
    search: for (const w of candidates)
      for (const order of sorted)
        for (const bottomLeft of [true, false]) {
          if (budget-- <= 0) break search;
          const t = packStrip(order, w, bottomLeft, rotate);
          if (t && (!best || isBetter(t, best))) best = t;
        }
  }

  // A single unrotated row always succeeds, so this only guards an exhausted budget.
  best ??= packStrip(sorted[0], cells.reduce((n, c) => n + c.w, 0), true, false)!;

  return {
    width: best.width,
    height: best.height,
    placements: new Map(
      best.placed.map(({ cell, x, y, rotated }) => [
        cell.item.id,
        { x, y, rotated, width: rotated ? cell.item.height : cell.item.width, height: rotated ? cell.item.width : cell.item.height },
      ]),
    ),
  };
}
