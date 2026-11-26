import type { LedTile, Screen, ScreenKind, Size } from './types';
import { MM_PER_UNIT } from './units';

export const KIND_LABEL: Record<ScreenKind, string> = {
  led: 'LED',
  projection: 'Projection',
  monitor: 'Monitor',
};

/** Native pixel resolution. */
export function nativeRes(s: Screen): Size {
  return s.kind === 'led'
    ? { width: s.tile.pxW * s.cols, height: s.tile.pxH * s.rows }
    : { width: s.pxW, height: s.pxH };
}

/** Physical size in millimeters. */
export function sizeMm(s: Screen): Size {
  return s.kind === 'led'
    ? { width: s.tile.mmW * s.cols, height: s.tile.mmH * s.rows }
    : { width: s.mmW, height: s.mmH };
}

/** Horizontal pixel density in pixels per inch. */
export function ppi(s: Screen): number {
  const mm = sizeMm(s).width;
  return mm > 0 ? nativeRes(s).width / (mm / MM_PER_UNIT.in) : 0;
}

/** Horizontal center-to-center pixel spacing in millimeters. */
export function pitchMm(s: Screen): number {
  const px = nativeRes(s).width;
  return px > 0 ? sizeMm(s).width / px : 0;
}

export function totalPixels(s: Screen): number {
  const r = nativeRes(s);
  return r.width * r.height;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** "16:9" when the ratio reduces to small whole numbers, otherwise "3.56:1". */
export function formatAspect({ width, height }: Size): string {
  if (!(width > 0 && height > 0)) return '-';
  if (Number.isInteger(width) && Number.isInteger(height)) {
    const g = gcd(width, height);
    const w = width / g;
    const h = height / g;
    if (w <= 64 && h <= 64) return `${w}:${h}`;
  }
  return `${(width / height).toFixed(2)}:1`;
}

/** Physical width/height in mm for a panel of the given diagonal and pixel aspect. */
export function sizeFromDiagonal(diagonalMm: number, res: Size): Size {
  const d = Math.hypot(res.width, res.height);
  return { width: (diagonalMm * res.width) / d, height: (diagonalMm * res.height) / d };
}

/** Every tag used by the given screens, sorted. */
export function allTags(screens: Screen[]): string[] {
  return [...new Set(screens.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b));
}

/** Generic 500 mm cabinets by pixel pitch. Edit the tile fields for anything else. */
export const TILE_PRESETS: LedTile[] = [
  { name: '1.9 mm · 500×500', pxW: 256, pxH: 256, mmW: 500, mmH: 500 },
  { name: '2.6 mm · 500×500', pxW: 192, pxH: 192, mmW: 500, mmH: 500 },
  { name: '2.9 mm · 500×500', pxW: 168, pxH: 168, mmW: 500, mmH: 500 },
  { name: '3.9 mm · 500×500', pxW: 128, pxH: 128, mmW: 500, mmH: 500 },
  { name: '4.8 mm · 500×500', pxW: 104, pxH: 104, mmW: 500, mmH: 500 },
  { name: '5.9 mm · 500×500', pxW: 84, pxH: 84, mmW: 500, mmH: 500 },
  { name: '2.6 mm · 500×1000', pxW: 192, pxH: 384, mmW: 500, mmH: 1000 },
  { name: '3.9 mm · 500×1000', pxW: 128, pxH: 256, mmW: 500, mmH: 1000 },
];

/** Problems that make a screen unusable in rasters. Empty = valid. */
export function screenIssues(s: Screen): string[] {
  const issues: string[] = [];
  const r = nativeRes(s);
  const m = sizeMm(s);
  if (!s.name.trim()) issues.push('Name is empty');
  if (!(r.width >= 1 && r.height >= 1) || !Number.isInteger(r.width) || !Number.isInteger(r.height))
    issues.push('Resolution must be whole pixels, at least 1×1');
  if (!(m.width > 0 && m.height > 0)) issues.push('Physical size must be greater than zero');
  if (s.kind === 'led' && !(Number.isInteger(s.cols) && Number.isInteger(s.rows) && s.cols >= 1 && s.rows >= 1))
    issues.push('Tile counts must be whole numbers, at least 1');
  return issues;
}
