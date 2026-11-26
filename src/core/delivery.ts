import { placeEntries, rasterSize, type Rect } from './design';
import { pack } from './pack';
import { newId } from './project';
import { nativeRes } from './screen';
import type { Delivery, Project, Screen, Size } from './types';

/** One screen's journey from the design raster into the delivery raster. */
export interface Region {
  id: string;
  screen: Screen;
  /** Whether the region is packed at its design (scaled) size or the screen's native resolution. */
  source: 'scaled' | 'native';
  /** Where the screen sits in the design raster. */
  src: Rect;
  /** Where it lands in the delivery raster. Width and height are swapped when rotated. */
  dst: Rect;
  /** Turned 90 degrees clockwise in the delivery raster. */
  rotated: boolean;
}

export interface DeliveryLayout {
  rasterName: string;
  /** Size of the design raster the delivery is packed from. */
  designSize: Size;
  size: Size;
  regions: Region[];
  /** Every screen in the design raster, in raster order: what the delivery can choose from. */
  candidates: Screen[];
  /** Screens the delivery lists that are not placed in its design raster. */
  missing: Screen[];
  /** Share of the delivery raster covered by screens. */
  fill: number;
}

export function newDelivery(name: string, designRasterId: string): Delivery {
  return { id: newId(), name, designRasterId, screenIds: null, padding: 0, align: 1, allowRotation: false, defaultSource: 'scaled', overrides: {} };
}

/**
 * Pack a delivery. The layout is always derived from the design raster, the
 * chosen screens and the packing settings, so it never goes stale.
 * Returns null when the delivery's design raster no longer exists.
 */
export function layoutDelivery(project: Project, delivery: Delivery): DeliveryLayout | null {
  const raster = project.designRasters.find((r) => r.id === delivery.designRasterId);
  if (!raster) return null;

  const wantedIds = delivery.screenIds && new Set(delivery.screenIds);
  const placed = placeEntries(raster, project.screens);
  const placedIds = new Set(placed.map((p) => p.id));

  const included = wantedIds ? placed.filter((p) => wantedIds.has(p.id)) : placed;
  const sized = included.map((p) => {
    const o = delivery.overrides[p.id] ?? {};
    const source = o.source ?? delivery.defaultSource;
    const size = source === 'native' ? nativeRes(p.screen) : { width: p.width, height: p.height };
    return { p, source, size, canRotate: delivery.allowRotation && !o.lockRotation };
  });

  const result = pack(
    sized.map(({ p, size, canRotate }) => ({ id: p.id, ...size, canRotate })),
    { padding: delivery.padding, align: delivery.align },
  );

  const regions: Region[] = sized.map(({ p, source }) => {
    const d = result.placements.get(p.id)!;
    return { id: p.id, screen: p.screen, source, src: { x: p.x, y: p.y, width: p.width, height: p.height }, dst: { x: d.x, y: d.y, width: d.width, height: d.height }, rotated: d.rotated };
  });

  const total = result.width * result.height;
  return {
    rasterName: raster.name,
    designSize: rasterSize(raster, placed),
    size: { width: result.width, height: result.height },
    regions,
    candidates: placed.map((p) => p.screen),
    missing: wantedIds ? project.screens.filter((s) => wantedIds.has(s.id) && !placedIds.has(s.id)) : [],
    fill: total > 0 ? regions.reduce((n, r) => n + r.dst.width * r.dst.height, 0) / total : 0,
  };
}

/**
 * The delivery's screen list after including or excluding some screens. Collapses back to
 * null ("every screen") once nothing in the design raster is left out.
 */
export function chooseScreens(layout: DeliveryLayout, ids: Iterable<string>): string[] | null {
  const chosen = new Set(ids);
  const list = layout.candidates.filter((s) => chosen.has(s.id)).map((s) => s.id);
  return list.length === layout.candidates.length ? null : list;
}

const csvCell = (v: string | number) => (typeof v === 'number' ? String(v) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Pixel map as CSV: one row per screen with its design and delivery rectangles. */
export function pixelMapCsv(layout: DeliveryLayout): string {
  const head = ['screen', 'packed_at', 'design_x', 'design_y', 'design_w', 'design_h', 'delivery_x', 'delivery_y', 'delivery_w', 'delivery_h', 'rotated_90_cw'];
  const rows = layout.regions.map((r) => [
    r.screen.name, r.source, r.src.x, r.src.y, r.src.width, r.src.height, r.dst.x, r.dst.y, r.dst.width, r.dst.height, r.rotated ? 'yes' : 'no',
  ]);
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}
