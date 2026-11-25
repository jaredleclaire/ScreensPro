import type { DeliveryLayout } from './delivery';
import { newId } from './project';
import { formatAspect } from './screen';
import type { Delivery, DesignRaster, SpecField, SpecSheet } from './types';

/** Rows a new sheet starts with. Values are left for the author to fill in. */
export const DEFAULT_FIELDS: string[] = ['Frame rate', 'Codec', 'Bit depth', 'Colour space', 'Alpha', 'Audio', 'File naming', 'Deliver by', 'Contact'];

export function newSpecSheet(title: string, deliveryId: string): SpecSheet {
  return {
    id: newId(),
    title,
    deliveryId,
    fields: DEFAULT_FIELDS.map((label) => ({ label, value: '' })),
    notes: '',
    show: { deliveryDiagram: true, designDiagram: true, screenList: true, pixelMap: true },
  };
}

const megapixels = (w: number, h: number) => `${((w * h) / 1e6).toFixed(2)} MP`;

/** Facts the sheet states on its own, always in step with the delivery. */
export function specFacts(layout: DeliveryLayout, delivery: Delivery, raster: DesignRaster): SpecField[] {
  const { size, designSize, regions } = layout;
  const rotated = regions.filter((r) => r.rotated).length;
  const native = regions.filter((r) => r.source === 'native').length;
  const facts: SpecField[] = [
    { label: 'Delivery raster', value: `${size.width} × ${size.height} px · ${formatAspect(size)} · ${megapixels(size.width, size.height)}` },
    { label: 'Design raster', value: `${designSize.width} × ${designSize.height} px · ${megapixels(designSize.width, designSize.height)} · ${raster.density} px/${raster.unit}` },
    { label: 'Screens', value: String(regions.length) },
  ];
  if (native) facts.push({ label: 'Native resolution', value: native === regions.length ? 'Every screen is packed at its native resolution' : `${native} of ${regions.length} screens are packed at native resolution` });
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
