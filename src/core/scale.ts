import { nativeRes, sizeMm } from './screen';
import type { ScaleContext, ScaleSpec, Screen, Size } from './types';
import { MM_PER_UNIT } from './units';

/**
 * Nearest even integer; exact odd values round up.
 * (Ledhead rounds to the nearest integer first and then bumps odd results up,
 * so 314.96 gives 316 there and 314 here.)
 */
export function roundToEven(value: number): number {
  return 2 * Math.round(value / 2);
}

/**
 * Turn a fractional size into whole pixels.
 * preserveAspect re-derives height from width using the native aspect ratio.
 */
function finalise(w: number, h: number, native: Size, even: boolean, preserveAspect: boolean): Size {
  if (preserveAspect && native.height > 0) h = w / (native.width / native.height);
  return even
    ? { width: Math.max(roundToEven(w), 2), height: Math.max(roundToEven(h), 2) }
    : { width: Math.max(Math.round(w), 1), height: Math.max(Math.round(h), 1) };
}

/** Resolve a scale spec to pixel dimensions for one screen. */
export function resolveScale(screen: Screen, spec: ScaleSpec | undefined, ctx: ScaleContext): Size {
  const native = nativeRes(screen);
  const s: ScaleSpec = spec ?? { mode: 'density' };
  if (s.mode === 'native') return native;

  const even = s.roundToEven ?? ctx.roundToEven;
  const keep = s.preserveAspect ?? false;

  switch (s.mode) {
    case 'density': {
      const perMm = (s.density ?? ctx.density) / MM_PER_UNIT[s.unit ?? ctx.unit];
      const mm = sizeMm(screen);
      return finalise(mm.width * perMm, mm.height * perMm, native, even, keep);
    }
    case 'manual':
      return finalise(s.width, s.height, native, even, keep);
    case 'factor':
      return finalise(native.width * s.factor, native.height * s.factor, native, even, keep);
  }
}

/**
 * A screen's design size: its own scaling, or `override` when a design raster
 * entry replaces it. `ctx` supplies the density a density spec inherits.
 */
export function designSize(screen: Screen, ctx: ScaleContext, override?: ScaleSpec): Size {
  return resolveScale(screen, override ?? screen.scale, ctx);
}

/** True when a spec is density mode at the surrounding context's density, the default. */
export function followsContext(spec: ScaleSpec | undefined): boolean {
  return !spec || (spec.mode === 'density' && spec.density === undefined && spec.unit === undefined);
}

/** Short description of a spec, e.g. "4 px/in", "Native", "1920 × 1080", "× 0.5". */
export function describeScale(spec: ScaleSpec | undefined, ctx: ScaleContext): string {
  const s: ScaleSpec = spec ?? { mode: 'density' };
  switch (s.mode) {
    case 'native':
      return 'Native';
    case 'density':
      return `${s.density ?? ctx.density} px/${s.unit ?? ctx.unit}`;
    case 'manual':
      return `${s.width} × ${s.height}`;
    case 'factor':
      return `× ${s.factor}`;
  }
}

/** Design width as a fraction of native width (1 = no resampling). */
export function scaleFactor(screen: Screen, design: Size): number {
  const n = nativeRes(screen).width;
  return n > 0 ? design.width / n : 0;
}
