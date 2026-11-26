import { newId } from './project';
import { designSize } from './scale';
import type { DesignEntry, DesignRaster, ScaleContext, Screen, Size } from './types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A design entry resolved to pixels. `id` is the screen id (one entry per screen per raster). */
export interface Placed extends Rect {
  id: string;
  entry: DesignEntry;
  screen: Screen;
}

export type Positions = Map<string, { x: number; y: number }>;

export function newDesignRaster(name: string, defaults: ScaleContext): DesignRaster {
  return { id: newId(), name, density: defaults.density, unit: defaults.unit, roundToEven: defaults.roundToEven, size: null, entries: [] };
}

/** Resolve every entry to a pixel rectangle. Entries whose screen no longer exists are skipped. */
export function placeEntries(raster: DesignRaster, screens: Screen[]): Placed[] {
  const byId = new Map(screens.map((s) => [s.id, s]));
  return raster.entries.flatMap((entry) => {
    const screen = byId.get(entry.screenId);
    if (!screen) return [];
    return [{ id: entry.screenId, entry, screen, x: entry.x, y: entry.y, ...designSize(screen, raster, entry.scale) }];
  });
}

/** Extent of the content measured from the raster origin. */
export function contentBounds(rects: Rect[]): Size {
  return {
    width: Math.max(0, ...rects.map((r) => r.x + r.width)),
    height: Math.max(0, ...rects.map((r) => r.y + r.height)),
  };
}

/** The raster's pixel size: its fixed size, or the content extent when set to auto. */
export function rasterSize(raster: DesignRaster, rects: Rect[]): Size {
  if (raster.size) return raster.size;
  const b = contentBounds(rects);
  return { width: Math.max(b.width, 1), height: Math.max(b.height, 1) };
}

const intersects = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Ids of every rectangle that overlaps another. */
export function overlappingIds(rects: (Rect & { id: string })[]): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++)
      if (intersects(rects[i], rects[j])) {
        ids.add(rects[i].id);
        ids.add(rects[j].id);
      }
  return ids;
}

/** Ids of rectangles that extend outside the raster. */
export function outOfBoundsIds(rects: (Rect & { id: string })[], size: Size): Set<string> {
  return new Set(rects.filter((r) => r.x < 0 || r.y < 0 || r.x + r.width > size.width || r.y + r.height > size.height).map((r) => r.id));
}

/** Lay rectangles out left to right in the order given, tops aligned. */
export function arrangeRow(rects: (Rect & { id: string })[], gap: number, origin = { x: 0, y: 0 }): Positions {
  const out: Positions = new Map();
  let x = origin.x;
  for (const r of rects) {
    out.set(r.id, { x, y: origin.y });
    x += r.width + gap;
  }
  return out;
}

export type AlignEdge = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/** Align rectangles to an edge or center line of their shared bounding box. */
export function alignRects(rects: (Rect & { id: string })[], edge: AlignEdge): Positions {
  const out: Positions = new Map();
  if (!rects.length) return out;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  for (const r of rects) {
    let { x, y } = r;
    if (edge === 'left') x = left;
    if (edge === 'right') x = right - r.width;
    if (edge === 'hcenter') x = Math.round((left + right - r.width) / 2);
    if (edge === 'top') y = top;
    if (edge === 'bottom') y = bottom - r.height;
    if (edge === 'vcenter') y = Math.round((top + bottom - r.height) / 2);
    out.set(r.id, { x, y });
  }
  return out;
}

export function applyPositions(raster: DesignRaster, positions: Positions): DesignRaster {
  return { ...raster, entries: raster.entries.map((e) => ({ ...e, ...(positions.get(e.screenId) ?? {}) })) };
}

interface SnapPair {
  /** Lines on the moving rectangles. */
  from: number[];
  /** Lines they may land on. */
  to: number[];
}

function snapAxis(pairs: SnapPair[], d: number, threshold: number): { d: number; guide: number | null } {
  let best: { diff: number; guide: number } | null = null;
  for (const { from, to } of pairs)
    for (const e of from)
      for (const t of to) {
        const diff = t - (e + d);
        if (Math.abs(diff) <= threshold && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, guide: t };
      }
  return best ? { d: d + best.diff, guide: best.guide } : { d, guide: null };
}

export interface SnapResult {
  dx: number;
  dy: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Adjust a drag offset when, within `threshold` pixels, an edge of a moving
 * rectangle meets an edge of a stationary one, or a center meets a center.
 * `frame` is the raster itself: its borders and center lines are targets too.
 * The closest match on each axis wins.
 */
export function snapMove(moving: Rect[], others: Rect[], dx: number, dy: number, threshold: number, frame?: Size): SnapResult {
  const sx = snapAxis(
    [
      { from: moving.flatMap((r) => [r.x, r.x + r.width]), to: [...others.flatMap((r) => [r.x, r.x + r.width]), ...(frame ? [0, frame.width] : [])] },
      { from: moving.map((r) => r.x + r.width / 2), to: [...others.map((r) => r.x + r.width / 2), ...(frame ? [frame.width / 2] : [])] },
    ],
    dx,
    threshold,
  );
  const sy = snapAxis(
    [
      { from: moving.flatMap((r) => [r.y, r.y + r.height]), to: [...others.flatMap((r) => [r.y, r.y + r.height]), ...(frame ? [0, frame.height] : [])] },
      { from: moving.map((r) => r.y + r.height / 2), to: [...others.map((r) => r.y + r.height / 2), ...(frame ? [frame.height / 2] : [])] },
    ],
    dy,
    threshold,
  );
  return { dx: sx.d, dy: sy.d, guideX: sx.guide, guideY: sy.guide };
}

/** True when the raster already hugs its screens: nothing to trim. */
export function isTrimmed(raster: DesignRaster, rects: Rect[]): boolean {
  if (!rects.length) return true;
  const b = contentBounds(rects);
  const atOrigin = Math.min(...rects.map((r) => r.x)) === 0 && Math.min(...rects.map((r) => r.y)) === 0;
  return atOrigin && (!raster.size || (raster.size.width === b.width && raster.size.height === b.height));
}

/**
 * Resize the raster to the outline of its screens: the layout is kept, shifted
 * so its top-left corner sits at the origin (and the front view with it), and a
 * fixed raster size is set to the bounding box. `rects` are the raster's placed entries.
 */
export function trimToContent(raster: DesignRaster, rects: Rect[]): DesignRaster {
  if (!rects.length) return raster;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const b = contentBounds(rects);
  return {
    ...raster,
    size: raster.size ? { width: b.width - left, height: b.height - top } : null,
    entries: raster.entries.map((e) => ({ ...e, x: e.x - left, y: e.y - top })),
    ...(raster.front ? { front: { x: raster.front.x - left, y: raster.front.y - top } } : {}),
  };
}

/** Append screens to the right of the existing content, tops at y = 0. Screens already present are skipped. */
export function addScreens(raster: DesignRaster, screens: Screen[], ids: string[], gap: number): DesignRaster {
  const present = new Set(raster.entries.map((e) => e.screenId));
  const placed = placeEntries(raster, screens);
  let x = placed.length ? contentBounds(placed).width + gap : 0;
  const entries = [...raster.entries];
  for (const id of ids) {
    const screen = screens.find((s) => s.id === id);
    if (!screen || present.has(id)) continue;
    present.add(id);
    entries.push({ screenId: id, x, y: 0 });
    x += designSize(screen, raster).width + gap;
  }
  return { ...raster, entries };
}

export function removeScreens(raster: DesignRaster, ids: Iterable<string>): DesignRaster {
  const gone = new Set(ids);
  return { ...raster, entries: raster.entries.filter((e) => !gone.has(e.screenId)) };
}

/** Share of the raster's pixels covered by screens (overlaps counted twice). */
export function coverage(rects: Rect[], size: Size): number {
  const total = size.width * size.height;
  return total > 0 ? rects.reduce((n, r) => n + r.width * r.height, 0) / total : 0;
}
