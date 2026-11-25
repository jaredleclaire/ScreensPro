export const UNITS = ['mm', 'cm', 'm', 'in', 'ft'] as const;
export type Unit = (typeof UNITS)[number];

/** All physical dimensions in a project are stored in millimetres. */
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
