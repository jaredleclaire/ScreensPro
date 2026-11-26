import type { Rect } from './design';
import type { LedScreen, LedTile, Screen, ScreenKind, Size, TilePos } from './types';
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

/**
 * The tiles left out of an LED wall: inside the grid, each listed once, in reading
 * order. Entries that fall outside the grid (after it was made smaller) are ignored.
 */
export function removedTiles(s: Screen): TilePos[] {
  if (s.kind !== 'led' || !s.removed?.length) return [];
  const seen = new Set<number>();
  for (const t of s.removed) {
    if (Number.isInteger(t.col) && Number.isInteger(t.row) && t.col >= 0 && t.row >= 0 && t.col < s.cols && t.row < s.rows) seen.add(t.row * s.cols + t.col);
  }
  return [...seen].sort((a, b) => a - b).map((i) => ({ col: i % s.cols, row: Math.floor(i / s.cols) }));
}

/** The screen with exactly these tiles removed; the field is dropped when none are. */
export function withRemoved(s: LedScreen, tiles: TilePos[]): LedScreen {
  const { removed: _old, ...rest } = s;
  const removed = removedTiles({ ...rest, removed: tiles });
  return removed.length ? { ...rest, removed } : rest;
}

/**
 * Where a screen's removed tiles fall when the screen is drawn in `rect`. With `rotated`
 * the screen is turned 90 degrees clockwise there, so its top edge runs down the right side.
 */
export function removedRects(s: Screen, rect: Rect, rotated = false): Rect[] {
  if (s.kind !== 'led') return [];
  // Unrotated size of the screen as drawn.
  const w = rotated ? rect.height : rect.width;
  const h = rotated ? rect.width : rect.height;
  return removedTiles(s).map((t) => {
    const u = (t.col * w) / s.cols;
    const v = (t.row * h) / s.rows;
    const tw = w / s.cols;
    const th = h / s.rows;
    return rotated ? { x: rect.x + rect.width - v - th, y: rect.y + u, width: th, height: tw } : { x: rect.x + u, y: rect.y + v, width: tw, height: th };
  });
}

/** Tiles actually in an LED wall. */
export const tileCount = (s: LedScreen): number => s.cols * s.rows - removedTiles(s).length;

/** Lit pixels: the native rectangle less any removed tiles. */
export function totalPixels(s: Screen): number {
  const r = nativeRes(s);
  return r.width * r.height - (s.kind === 'led' ? removedTiles(s).length * s.tile.pxW * s.tile.pxH : 0);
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
  else if (s.kind === 'led' && tileCount(s) === 0) issues.push('Every tile is removed');
  return issues;
}
