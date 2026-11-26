import { placeEntries, type Placed } from './design';
import { sizeMm } from './screen';
import { projectSurfaces, readModel, surfaceKey } from './surfaces';
import type { DesignRaster, ScaleContext, Screen, SetModel } from './types';
import { MM_PER_UNIT } from './units';
import { screenCorners, transform } from '../viewer/viewer.js';

/**
 * The set seen from the front, as an orthographic view straight down -Z: millimeters,
 * +X to the audience's right, +Y up. Depth is dropped, so a screen facing the audience
 * keeps its full width and one turned side-on shrinks to a sliver.
 */

/** Where a screen falls in the front view. */
export interface FrontScreen {
  /** Its outline: the projected corners for a screen placed by position, the bounding box of its surfaces for one on the set model. */
  outline: [number, number][];
  left: number;
  right: number;
  bottom: number;
  top: number;
  /** What located it. The set model wins over a screen's own position, as it does in 3D views. */
  from: 'model' | 'position';
}

function fromPoints(points: [number, number][], from: FrontScreen['from']): FrontScreen {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { outline: points, left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys), from };
}

/**
 * Every screen that has a place in the set's front view, by screen id. A screen is found on
 * the set model when any of the model's surfaces show it (by name or set by hand), and
 * otherwise by its own position. Screens with neither are left out.
 */
export function frontScreens(screens: Screen[], model: SetModel | null): Map<string, FrontScreen> {
  const out = new Map<string, FrontScreen>();
  const glb = readModel(model)?.glb;
  if (glb) {
    const shows = new Map(projectSurfaces(model, screens).flatMap((s) => (s.screenId ? [[surfaceKey(s.object, s.material), s.screenId] as const] : [])));
    const box = new Map<string, { l: number; r: number; b: number; t: number }>();
    for (const p of glb.prims) {
      const id = shows.get(surfaceKey(p.object, p.material.name));
      if (!id) continue;
      const bb = box.get(id) ?? { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity };
      for (let i = 0; i < p.positions.length; i += 3) {
        const [x, y] = transform(p.world, [p.positions[i], p.positions[i + 1], p.positions[i + 2]]);
        bb.l = Math.min(bb.l, x * 1000);
        bb.r = Math.max(bb.r, x * 1000);
        bb.b = Math.min(bb.b, y * 1000);
        bb.t = Math.max(bb.t, y * 1000);
      }
      box.set(id, bb);
    }
    for (const [id, { l, r, b, t }] of box) {
      if (l <= r) out.set(id, fromPoints([[l, b], [r, b], [r, t], [l, t]], 'model'));
    }
  }
  for (const s of screens) {
    if (out.has(s.id) || !s.placement) continue;
    const p = s.placement;
    const mm = sizeMm(s);
    const corners = screenCorners({ name: s.name, color: s.color, w: mm.width / 1000, h: mm.height / 1000, x: p.x / 1000, y: p.y / 1000, z: p.z / 1000, rx: p.rotX, ry: p.rotY, rz: p.rotZ });
    out.set(s.id, fromPoints(corners.map(([x, y]) => [x * 1000, y * 1000]), 'position'));
  }
  return out;
}

/** Design pixels per millimeter at a raster's density. */
export const pxPerMm = (ctx: ScaleContext) => ctx.density / MM_PER_UNIT[ctx.unit];

/** Front-view millimeters to raster pixels, given where the stage origin falls in the raster. */
export function frontToRaster(ctx: ScaleContext, origin: { x: number; y: number }, x: number, y: number): { x: number; y: number } {
  const k = pxPerMm(ctx);
  return { x: origin.x + x * k, y: origin.y - y * k };
}

export interface FrontLayout {
  raster: DesignRaster;
  /** Screens placed where they sit in the front view. */
  placed: string[];
  /** Screens in the raster with no place in the set, set in a row underneath. */
  unplaced: string[];
}

/**
 * Place the raster's screens as the set's front view has them: each screen's center lands
 * on its center in the front view, at the raster's density. A screen keeps its own design
 * size, so one scaled other than by the raster's density keeps its spacing but not its
 * physical share of the set. The layout is moved so it starts at the raster origin, and
 * screens with no place in the set follow in a row underneath, `gap` pixels apart.
 * The raster's size is left as it is. Records where the stage origin landed, so the
 * front view can be drawn behind the layout.
 */
export function layoutFromFront(raster: DesignRaster, screens: Screen[], front: Map<string, FrontScreen>, gap: number): FrontLayout {
  const rects = placeEntries(raster, screens);
  const found = rects.filter((r) => front.has(r.id));
  const rest = rects.filter((r) => !front.has(r.id));
  if (!found.length) return { raster, placed: [], unplaced: rest.map((r) => r.id) };

  const raw = new Map(
    found.map((r) => {
      const f = front.get(r.id)!;
      const c = frontToRaster(raster, { x: 0, y: 0 }, (f.left + f.right) / 2, (f.bottom + f.top) / 2);
      return [r.id, { x: Math.round(c.x - r.width / 2), y: Math.round(c.y - r.height / 2) }];
    }),
  );
  const minX = Math.min(...[...raw.values()].map((p) => p.x));
  const minY = Math.min(...[...raw.values()].map((p) => p.y));
  const positions = new Map([...raw].map(([id, p]) => [id, { x: p.x - minX, y: p.y - minY }]));

  let x = 0;
  const below = Math.max(...found.map((r) => positions.get(r.id)!.y + r.height)) + gap;
  for (const r of rest) {
    positions.set(r.id, { x, y: below });
    x += r.width + gap;
  }
  return {
    raster: { ...raster, front: { x: -minX, y: -minY }, entries: raster.entries.map((e) => ({ ...e, ...(positions.get(e.screenId) ?? {}) })) },
    placed: found.map((r) => r.id),
    unplaced: rest.map((r) => r.id),
  };
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Where the stage origin falls in the raster when nothing has recorded it: lined up with
 * the screens as they are now laid out (the median offset, so a few moved screens do not
 * pull it off), or, when none of them is in the front view, with the top-left of the set
 * at the raster origin. Null when nothing is in the front view.
 */
export function guessFrontOrigin(raster: DesignRaster, rects: Placed[], front: Map<string, FrontScreen>, extent?: { left: number; top: number }): { x: number; y: number } | null {
  const k = pxPerMm(raster);
  const found = rects.filter((r) => front.has(r.id));
  if (found.length) {
    const dx = found.map((r) => r.x + r.width / 2 - ((front.get(r.id)!.left + front.get(r.id)!.right) / 2) * k);
    const dy = found.map((r) => r.y + r.height / 2 + ((front.get(r.id)!.bottom + front.get(r.id)!.top) / 2) * k);
    return { x: Math.round(median(dx)), y: Math.round(median(dy)) };
  }
  const all = [...front.values()];
  const left = extent?.left ?? (all.length ? Math.min(...all.map((f) => f.left)) : null);
  const top = extent?.top ?? (all.length ? Math.max(...all.map((f) => f.top)) : null);
  if (left === null || top === null) return null;
  return { x: Math.round(-left * k), y: Math.round(top * k) };
}
