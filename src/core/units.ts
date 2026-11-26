export const UNITS = ['mm', 'cm', 'm', 'in', 'ft'] as const;
export type Unit = (typeof UNITS)[number];

/** All physical dimensions in a project are stored in millimeters. */
export const MM_PER_UNIT: Record<Unit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

export function convert(value: number, from: Unit, to: Unit): number {
  return (value * MM_PER_UNIT[from]) / MM_PER_UNIT[to];
}

export const fromMm = (mm: number, to: Unit) => mm / MM_PER_UNIT[to];
export const toMm = (value: number, from: Unit) => value * MM_PER_UNIT[from];

const SIZE_DECIMALS: Record<Unit, number> = { mm: 0, cm: 1, m: 2, in: 1, ft: 2 };

export const fmtLen = (mm: number, unit: Unit) => fromMm(mm, unit).toFixed(SIZE_DECIMALS[unit]);
export const fmtSize = (mm: { width: number; height: number }, unit: Unit) => `${fmtLen(mm.width, unit)} × ${fmtLen(mm.height, unit)} ${unit}`;
