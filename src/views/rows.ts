import { resolveScale, scaleFactor } from '../core/scale';
import { KIND_LABEL, nativeRes, pitchMm, ppi, screenIssues, sizeMm } from '../core/screen';
import type { ProjectSettings, Screen, Size } from '../core/types';
import { fromMm, type Unit } from '../core/units';

/** A screen plus everything the list views derive from it. */
export interface Row {
  screen: Screen;
  native: Size;
  mm: Size;
  design: Size;
  ppi: number;
  pitch: number;
  factor: number;
  pixels: number;
  issues: string[];
}

export function buildRow(screen: Screen, settings: ProjectSettings): Row {
  const native = nativeRes(screen);
  const design = resolveScale(screen, undefined, settings);
  return {
    screen,
    native,
    mm: sizeMm(screen),
    design,
    ppi: ppi(screen),
    pitch: pitchMm(screen),
    factor: scaleFactor(screen, design),
    pixels: native.width * native.height,
    issues: screenIssues(screen),
  };
}

export type SortKey = 'name' | 'kind' | 'native' | 'aspect' | 'size' | 'pitch' | 'ppi' | 'design' | 'factor' | 'pixels';

const SORTERS: Record<SortKey, (r: Row) => number | string> = {
  name: (r) => r.screen.name.toLowerCase(),
  kind: (r) => KIND_LABEL[r.screen.kind],
  native: (r) => r.native.width,
  aspect: (r) => r.native.width / r.native.height,
  size: (r) => r.mm.width,
  pitch: (r) => r.pitch,
  ppi: (r) => r.ppi,
  design: (r) => r.design.width,
  factor: (r) => r.factor,
  pixels: (r) => r.pixels,
};

export function sortRows(rows: Row[], key: SortKey | null, dir: 1 | -1): Row[] {
  if (!key) return rows;
  const get = SORTERS[key];
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * dir;
  });
}

export function matchesQuery(row: Row, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const s = row.screen;
  const haystack = [s.name, KIND_LABEL[s.kind], ...s.tags, `${row.native.width}x${row.native.height}`].join(' ').toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

export type GroupBy = 'none' | 'kind' | 'tag';

export interface Section {
  key: string;
  label: string | null;
  rows: Row[];
}

/** Split rows into labelled sections. A screen with several tags appears under each. */
export function sectionRows(rows: Row[], by: GroupBy): Section[] {
  if (by === 'none') return [{ key: 'all', label: null, rows }];
  const map = new Map<string, Row[]>();
  const add = (label: string, row: Row) => map.set(label, [...(map.get(label) ?? []), row]);
  for (const row of rows) {
    if (by === 'kind') add(KIND_LABEL[row.screen.kind], row);
    else if (row.screen.tags.length) row.screen.tags.forEach((t) => add(t, row));
    else add('Untagged', row);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === 'Untagged' ? 1 : b === 'Untagged' ? -1 : a.localeCompare(b)))
    .map(([label, r]) => ({ key: label, label, rows: r }));
}

const SIZE_DECIMALS: Record<Unit, number> = { mm: 0, cm: 1, m: 2, in: 1, ft: 2 };

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export const fmtRes = (s: Size) => `${s.width} × ${s.height}`;
export const fmtLen = (mm: number, unit: Unit) => fromMm(mm, unit).toFixed(SIZE_DECIMALS[unit]);
export const fmtSize = (mm: Size, unit: Unit) => `${fmtLen(mm.width, unit)} × ${fmtLen(mm.height, unit)} ${unit}`;
export const fmtPercent = (f: number) => `${(f * 100).toFixed(f < 0.1 ? 1 : 0)}%`;
export const fmtMegapixels = (px: number) => `${(px / 1e6).toFixed(2)} MP`;
