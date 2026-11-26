import { layoutDelivery } from './delivery';
import { placeEntries, rasterSize } from './design';
import type { Delivery, Project } from './types';

/**
 * Application-neutral comp layout: design rasters and deliveries as a flat
 * list of comps and nested layers that any compositing exporter can walk.
 *
 * The structure mirrors the usual content workflow:
 *
 *   design comp    one per design raster, at the raster's size. Content is
 *                  authored here.
 *   screen comp    one per screen in a design raster, at the size of its
 *                  region. Nests the design comp, shifted so the screen's
 *                  region lands exactly on the comp.
 *   delivery comp  one per delivery. Lays the screen comps out in the packed
 *                  raster, scaled where a screen is packed at its native
 *                  resolution and turned where the packer rotated it.
 *
 * All coordinates are pixels with (0, 0) at the top-left.
 */

export type CompGroup = 'design' | 'screen' | 'delivery';

export interface CompLayer {
  /** Key of another comp, always one that appears earlier in the list. */
  source: string;
  /** The point in the source that is pinned to `position` in the comp. */
  anchor: [number, number];
  position: [number, number];
  /** [x, y] in percent. */
  scale: [number, number];
  /** Degrees clockwise about the anchor. */
  rotation: number;
}

export interface Comp {
  key: string;
  group: CompGroup;
  name: string;
  width: number;
  height: number;
  /** Bottom to top. */
  layers: CompLayer[];
}

export interface CompLayout {
  name: string;
  frameRate: number;
  /** Seconds. */
  duration: number;
  comps: Comp[];
}

export interface CompOptions {
  /** Name of the root folder the comps are grouped under. Defaults to the project name. */
  name?: string;
  frameRate?: number;
  duration?: number;
}

export const DEFAULT_FRAME_RATE = 30;
export const DEFAULT_DURATION = 10;

const percent = (target: number, source: number) => (source ? (100 * target) / source : 100);

/**
 * Build the comp layout for some deliveries and the design rasters they are
 * packed from. Deliveries whose design raster no longer exists are skipped.
 * Throws when nothing is left to build.
 */
export function buildCompLayout(project: Project, deliveries: Delivery[], options: CompOptions = {}): CompLayout {
  const layouts = deliveries.flatMap((delivery) => {
    const layout = layoutDelivery(project, delivery);
    return layout ? [{ delivery, layout }] : [];
  });
  if (!layouts.length) throw new Error('Nothing to export: no delivery with a design raster.');

  const usedIds = new Set(layouts.map((l) => l.delivery.designRasterId));
  const rasters = project.designRasters.filter((r) => usedIds.has(r.id));
  // A screen can be a different size in each design raster, so screen comps belong to a raster.
  const several = rasters.length > 1;
  const screenKey = (rasterId: string, screenId: string) => `screen:${rasterId}:${screenId}`;

  const designComps: Comp[] = [];
  const screenComps: Comp[] = [];
  for (const raster of rasters) {
    const placed = placeEntries(raster, project.screens);
    const size = rasterSize(raster, placed);
    designComps.push({ key: `design:${raster.id}`, group: 'design', name: raster.name, ...size, layers: [] });
    for (const p of placed) {
      screenComps.push({
        key: screenKey(raster.id, p.id),
        group: 'screen',
        name: several ? `${p.screen.name} (${raster.name})` : p.screen.name,
        width: p.width,
        height: p.height,
        layers: [{ source: `design:${raster.id}`, anchor: [p.x, p.y], position: [0, 0], scale: [100, 100], rotation: 0 }],
      });
    }
  }

  const deliveryComps: Comp[] = layouts.map(({ delivery, layout }) => ({
    key: `delivery:${delivery.id}`,
    group: 'delivery',
    name: delivery.name,
    ...layout.size,
    layers: layout.regions.map(({ id, src, dst, rotated }): CompLayer => {
      const source = screenKey(delivery.designRasterId, id);
      // Turned 90 degrees clockwise, the screen's top-left corner sits at the region's
      // top-right and its top edge runs down the region's right-hand side.
      return rotated
        ? { source, anchor: [0, 0], position: [dst.x + dst.width, dst.y], scale: [percent(dst.height, src.width), percent(dst.width, src.height)], rotation: 90 }
        : { source, anchor: [0, 0], position: [dst.x, dst.y], scale: [percent(dst.width, src.width), percent(dst.height, src.height)], rotation: 0 };
    }),
  }));

  return {
    name: options.name ?? project.name,
    frameRate: options.frameRate ?? DEFAULT_FRAME_RATE,
    duration: options.duration ?? DEFAULT_DURATION,
    comps: [...designComps, ...screenComps, ...deliveryComps],
  };
}
