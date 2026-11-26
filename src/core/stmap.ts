import type { DeliveryLayout, Region } from './delivery';
import { removedTiles } from './screen';
import type { Size } from './types';

/**
 * ST maps (UV maps) for moving pictures between a design raster and its
 * delivery. Each pixel of the map says where in the *source* image to sample:
 * red = U (across), green = V (up or down), alpha = 1 inside a screen and 0
 * in the empty space between screens. Tiles removed from an LED screen count
 * as empty space: there is nothing there to show a picture.
 */

export type StMapDirection =
  /** Map at delivery size that samples the design raster: turns a design render into the delivery. */
  | 'designToDelivery'
  /** Map at design size that samples the delivery: unpacks a delivery back into the design layout. */
  | 'deliveryToDesign';

export interface StMapOptions {
  /**
   * Where V = 0 sits in the source. 'bottom' is the convention of Nuke's
   * STMap node and of 3D-render UV passes; 'top' matches image row order.
   */
  vOrigin: 'bottom' | 'top';
  /**
   * 'center': U = x / width with x measured to pixel centers (x + 0.5), so the
   * image edges are 0 and 1. This is what Nuke's STMap expects.
   * 'edge': the first pixel center is 0 and the last is 1, U = x / (width - 1).
   */
  normalize: 'center' | 'edge';
}

export const DEFAULT_STMAP: StMapOptions = { vOrigin: 'bottom', normalize: 'center' };

export interface StMap extends Size {
  /** Size of the image the map samples from. */
  source: Size;
  /** Fill one row (y = 0 at the top) of zeroed R, G, B, A buffers. */
  fillRow: (y: number, rgba: Float32Array[]) => void;
}

/** Size of a region before any rotation. */
const packedSize = (r: Region): Size => (r.rotated ? { width: r.dst.height, height: r.dst.width } : { width: r.dst.width, height: r.dst.height });

/**
 * Continuous source position for the output position (ox, oy), both measured
 * in pixels from the top-left corner (so a pixel center is at +0.5).
 *
 * A rotated region is turned 90 degrees clockwise in the delivery: the top
 * edge of the screen runs down the region's right-hand side.
 */
export function mapPoint(r: Region, direction: StMapDirection, ox: number, oy: number): { x: number; y: number } {
  const p = packedSize(r);
  if (direction === 'designToDelivery') {
    const lx = ox - r.dst.x;
    const ly = oy - r.dst.y;
    const a = r.rotated ? ly : lx;
    const b = r.rotated ? r.dst.width - lx : ly;
    return { x: r.src.x + (a * r.src.width) / p.width, y: r.src.y + (b * r.src.height) / p.height };
  }
  const a = ((ox - r.src.x) * p.width) / r.src.width;
  const b = ((oy - r.src.y) * p.height) / r.src.height;
  return r.rotated ? { x: r.dst.x + r.dst.width - b, y: r.dst.y + a } : { x: r.dst.x + a, y: r.dst.y + b };
}

export function stMap(layout: DeliveryLayout, direction: StMapDirection, o: StMapOptions): StMap {
  const toDelivery = direction === 'designToDelivery';
  const out = toDelivery ? layout.size : layout.designSize;
  const source = toDelivery ? layout.designSize : layout.size;
  const norm = (v: number, n: number) => (o.normalize === 'center' ? v / n : n > 1 ? (v - 0.5) / (n - 1) : 0);

  // Removed tiles of each region's screen, as row * cols + col. Most screens have none.
  const holes = new Map<Region, Set<number>>();
  for (const region of layout.regions) {
    const s = region.screen;
    const gone = removedTiles(s);
    if (s.kind === 'led' && gone.length) holes.set(region, new Set(gone.map((t) => t.row * s.cols + t.col)));
  }
  /** Whether a point of the design raster inside the region falls on a removed tile. */
  const removedAt = (region: Region, gone: Set<number>, dx: number, dy: number) => {
    const s = region.screen;
    if (s.kind !== 'led') return false;
    const col = Math.min(s.cols - 1, Math.max(0, Math.floor(((dx - region.src.x) * s.cols) / region.src.width)));
    const row = Math.min(s.rows - 1, Math.max(0, Math.floor(((dy - region.src.y) * s.rows) / region.src.height)));
    return gone.has(row * s.cols + col);
  };

  const fillRow = (y: number, [r, g, , a]: Float32Array[]) => {
    for (const region of layout.regions) {
      const gone = holes.get(region);
      const rect = toDelivery ? region.dst : region.src;
      if (y < rect.y || y >= rect.y + rect.height) continue;
      const x0 = Math.max(0, rect.x);
      const x1 = Math.min(out.width, rect.x + rect.width);
      for (let x = x0; x < x1; x++) {
        const s = mapPoint(region, direction, x + 0.5, y + 0.5);
        // The region's source rectangle is in the design raster, which is this map's source or its output.
        if (gone && (toDelivery ? removedAt(region, gone, s.x, s.y) : removedAt(region, gone, x + 0.5, y + 0.5))) continue;
        const v = norm(s.y, source.height);
        r[x] = norm(s.x, source.width);
        g[x] = o.vOrigin === 'bottom' ? 1 - v : v;
        a[x] = 1;
      }
    }
  };
  return { ...out, source, fillRow };
}
