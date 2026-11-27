import { contentBounds, placeEntries, rasterSize, type Rect } from './design';
import { pack } from './pack';
import { newId } from './project';
import { nativeRes } from './screen';
import type { Delivery, ManualPlacement, Project, Screen, Size } from './types';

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
  arrangement: 'pack' | 'manual';
  /** Placed by hand only: included screens with no position yet, packed below the placed ones. */
  unplaced: string[];
}

export function newDelivery(name: string, designRasterId: string): Delivery {
  return { id: newId(), name, designRasterId, screenIds: null, padding: 0, align: 1, allowRotation: false, defaultSource: 'scaled', overrides: {} };
}

/**
 * Lay out a delivery: packed, or at the positions placed by hand. The layout is always
 * derived from the design raster, the chosen screens and the settings, so it never goes stale.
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

  const manual = delivery.arrangement === 'manual';
  const placements = manual ? (delivery.manual?.placements ?? {}) : {};
  const byHand = manual ? sized.filter(({ p }) => placements[p.id]) : [];
  const toPack = manual ? sized.filter(({ p }) => !placements[p.id]) : sized;

  const result = pack(
    toPack.map(({ p, size, canRotate }) => ({ id: p.id, ...size, canRotate: canRotate && !manual })),
    { padding: delivery.padding, align: delivery.align },
  );

  const dst = new Map<string, Rect & { rotated: boolean }>();
  for (const { p, size } of byHand) {
    const { x, y, rotated } = placements[p.id];
    dst.set(p.id, { x, y, width: rotated ? size.height : size.width, height: rotated ? size.width : size.height, rotated: !!rotated });
  }
  // Screens not placed yet go in a packed block under the placed ones, on the alignment grid.
  const below = byHand.length ? Math.ceil((contentBounds([...dst.values()]).height + delivery.padding) / Math.max(1, delivery.align)) * Math.max(1, delivery.align) : 0;
  for (const [id, d] of result.placements) dst.set(id, { ...d, y: d.y + below });

  const regions: Region[] = sized.map(({ p, source }) => {
    const { rotated, ...d } = dst.get(p.id)!;
    return { id: p.id, screen: p.screen, source, src: { x: p.x, y: p.y, width: p.width, height: p.height }, dst: d, rotated };
  });

  const fixed = manual ? delivery.manual?.size : null;
  const extent = contentBounds(regions.map((r) => r.dst));
  const size = fixed ?? (manual ? extent : { width: result.width, height: result.height });
  const total = size.width * size.height;
  return {
    rasterName: raster.name,
    designSize: rasterSize(raster, placed),
    size,
    regions,
    candidates: placed.map((p) => p.screen),
    missing: wantedIds ? project.screens.filter((s) => wantedIds.has(s.id) && !placedIds.has(s.id)) : [],
    fill: total > 0 ? regions.reduce((n, r) => n + r.dst.width * r.dst.height, 0) / total : 0,
    arrangement: manual ? 'manual' : 'pack',
    unplaced: manual ? toPack.map(({ p }) => p.id) : [],
  };
}

/** Where the packer puts each of the delivery's screens, as hand placements to start from. */
export function packedPlacements(project: Project, delivery: Delivery): Record<string, ManualPlacement> {
  const layout = layoutDelivery(project, { ...delivery, arrangement: undefined });
  return Object.fromEntries((layout?.regions ?? []).map((r) => [r.id, { x: r.dst.x, y: r.dst.y, ...(r.rotated ? { rotated: true as const } : {}) }]));
}

/**
 * The delivery switched to hand placement. The first time, it starts from the packed layout;
 * after that, the positions it had last time come back.
 */
export function placeByHand(project: Project, delivery: Delivery): Delivery {
  const placements = delivery.manual?.placements ?? {};
  const layout = layoutDelivery(project, delivery);
  const placedBefore = layout?.regions.some((r) => placements[r.id]);
  return {
    ...delivery,
    arrangement: 'manual',
    manual: { size: delivery.manual?.size ?? null, placements: placedBefore ? placements : { ...placements, ...packedPlacements(project, delivery) } },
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
