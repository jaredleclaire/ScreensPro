import type { DeliveryLayout } from './delivery';
import { placeEntries, rasterSize, type Placed } from './design';
import { newId } from './project';
import { formatAspect } from './screen';
import type { Delivery, DesignRaster, Project, Screen, Size, SpecBlock, SpecField, SpecSheet } from './types';

/** Example values shown in an empty row, keyed by its label. Never printed. */
export const FIELD_HINTS: Record<string, string> = {
  'Show Dates': 'e.g. 12 to 14 March 2027',
  Codec: 'e.g. HAP Q, NotchLC, ProRes 4444',
  Container: 'e.g. .mov',
  'Frame Rate': 'e.g. 59.94 fps',
  'Bit Depth': 'e.g. 8-bit, 10-bit',
  'Color Space': 'e.g. Rec. 709, gamma 2.4',
  Alpha: 'e.g. none, straight, premultiplied',
  Audio: 'e.g. none, embedded 48 kHz stereo',
  Method: 'e.g. file transfer link, shared drive',
  'File Naming': 'e.g. SHOW_cue_template_v001.mov',
  Versioning: 'e.g. v001, v002 per revision',
};

const FORMAT_BODY =
  'Render each file at exactly the pixel dimensions of its template, with no scaling, letterboxing or added padding. ' +
  'Use square pixels, progressive frames and a constant frame rate throughout. ' +
  'Areas of a template that fall outside every screen are never seen and should be left black.';

const DELIVERY_BODY =
  'Deliver one file per template for each cue, named as set out above. ' +
  'Every revision gets a new version number: never reuse a filename for a file that has changed. ' +
  'Check each file against the test pattern for its template before sending it.';

export function textBlock(title: string, labels: string[] = [], body = ''): Extract<SpecBlock, { kind: 'text' }> {
  return { id: newId(), kind: 'text', title, fields: labels.map((label) => ({ label, value: '' })), body };
}

/** The sections a new sheet starts with. Row values are left for the author to fill in. */
export function defaultBlocks(): SpecBlock[] {
  return [
    textBlock('Show', ['Show', 'Client', 'Venue', 'Show Dates', 'Content Due', 'Screens Producer', 'Contact', 'Version']),
    { id: newId(), kind: 'screens', title: 'Screens' },
    { id: newId(), kind: 'viewer', title: '3D View' },
    { id: newId(), kind: 'designs', title: 'Design Rasters' },
    { id: newId(), kind: 'templates', title: 'Delivery Rasters' },
    textBlock('Video Format', ['Codec', 'Container', 'Frame Rate', 'Bit Depth', 'Color Space', 'Alpha', 'Audio'], FORMAT_BODY),
    textBlock('Delivery', ['Method', 'Deliver To', 'File Naming', 'Versioning', 'Deliver By', 'Contact'], DELIVERY_BODY),
    textBlock('Notes'),
  ];
}

export function newSpecSheet(title: string, deliveryIds: string[]): SpecSheet {
  return { id: newId(), title, deliveryIds, blocks: defaultBlocks(), show: { deliveryDiagram: true, pixelMap: true } };
}

/** Rows that print: both a label and a value. */
export const filledFields = (fields: SpecField[]) => fields.filter((f) => f.label.trim() && f.value.trim());

/** Generated blocks always print; a text block prints once it has a filled row or some prose. */
export const blockPrints = (b: SpecBlock) => b.kind !== 'text' || filledFields(b.fields).length > 0 || b.body.trim() !== '';

/** Remove deliveries that fail `keep` from every sheet, dropping sheets left with none. */
export function keepDeliveries(sheets: SpecSheet[], keep: (deliveryId: string) => boolean): SpecSheet[] {
  return sheets.flatMap((s) => {
    const deliveryIds = s.deliveryIds.filter(keep);
    if (deliveryIds.length === s.deliveryIds.length) return [s];
    return deliveryIds.length ? [{ ...s, deliveryIds }] : [];
  });
}

/** Every screen used by the given templates, in order of first appearance, with the templates that use it. */
export function screensInUse(templates: { name: string; layout: DeliveryLayout }[]): { screen: Screen; usedIn: string[] }[] {
  const out = new Map<string, { screen: Screen; usedIn: string[] }>();
  for (const t of templates) {
    for (const r of t.layout.regions) {
      const row = out.get(r.screen.id) ?? { screen: r.screen, usedIn: [] };
      if (!row.usedIn.includes(t.name)) row.usedIn.push(t.name);
      out.set(r.screen.id, row);
    }
  }
  return [...out.values()];
}

/** A design raster as a sheet documents it: laid out in full, whichever deliveries use it. */
export interface DesignSection {
  raster: DesignRaster;
  size: Size;
  placed: Placed[];
  /** Screen id -> its number in this raster. Delivery diagrams and pixel maps reuse these numbers. */
  numbers: Map<string, number>;
  /** Screen id -> names of the sheet's deliveries that include it. */
  usedIn: Map<string, string[]>;
}

/** The distinct design rasters behind a sheet's deliveries, in project order. */
export function designSections(project: Project, deliveries: { delivery: Delivery; layout: DeliveryLayout | null }[]): DesignSection[] {
  const used = new Set(deliveries.map((d) => d.delivery.designRasterId));
  return project.designRasters
    .filter((r) => used.has(r.id))
    .map((raster) => {
      const placed = placeEntries(raster, project.screens);
      const usedIn = new Map<string, string[]>(placed.map((p) => [p.id, []]));
      for (const { delivery, layout } of deliveries) {
        if (delivery.designRasterId !== raster.id || !layout) continue;
        for (const r of layout.regions) usedIn.get(r.id)?.push(delivery.name);
      }
      return { raster, size: rasterSize(raster, placed), placed, numbers: new Map(placed.map((p, i) => [p.id, i + 1])), usedIn };
    });
}

const megapixels = (w: number, h: number) => `${((w * h) / 1e6).toFixed(2)} MP`;

/** Facts the sheet states on its own, always in step with the delivery. */
export function specFacts(layout: DeliveryLayout, delivery: Delivery): SpecField[] {
  const { size, designSize, regions } = layout;
  const rotated = regions.filter((r) => r.rotated).length;
  const native = regions.filter((r) => r.source === 'native').length;
  const facts: SpecField[] = [
    { label: 'Design Raster', value: `${layout.rasterName} · ${designSize.width} × ${designSize.height} px` },
    { label: 'Delivery Raster', value: `${size.width} × ${size.height} px · ${formatAspect(size)} · ${megapixels(size.width, size.height)}` },
    { label: 'Screens', value: String(regions.length) },
  ];
  if (native) facts.push({ label: 'Native Resolution', value: native === regions.length ? 'Every screen is packed at its native resolution' : `${native} of ${regions.length} screens are packed at native resolution` });
  if (rotated) facts.push({ label: 'Rotation', value: `${rotated} ${rotated === 1 ? 'screen is' : 'screens are'} turned 90° clockwise in the delivery` });
  if (delivery.padding > 0) facts.push({ label: 'Padding', value: `${delivery.padding} px between screens` });
  return facts;
}

/** Move the item at `index` one place up (-1) or down (+1); out-of-range moves are ignored. */
export function moveItem<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[index], out[to]] = [out[to], out[index]];
  return out;
}
