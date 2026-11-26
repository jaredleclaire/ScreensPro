import { decodeBase64, readGlb, type Glb, type ViewerSurface } from '../viewer/viewer.js';
import type { Screen, SetModel, SurfaceAssignment } from './types';

/**
 * How a surface's UVs suit a test pattern, which fills the UV square from (0,0) to (1,1).
 *
 * none    - no UVs, so no pattern can be mapped; the surface stays as authored.
 * fill    - the UVs span the square: the whole pattern shows.
 * partial - the UVs cover less than 90% of the square across or down: part of the pattern shows.
 * outside - the UVs reach outside the square: the pattern's edge pixels are stretched there.
 */
export type UvFit = 'none' | 'fill' | 'partial' | 'outside';

/** One object's use of one material: the unit a pattern is put on. */
export interface Surface {
  object: string;
  material: string;
  triangles: number;
  uv: UvFit;
}

/**
 * Why a surface shows what it does.
 *
 * manual   - set by hand to a screen.
 * authored - set by hand to show as authored.
 * material - its material name matches the screen's name.
 * object   - its object name matches the screen's name.
 * none     - nothing matches, so it shows as authored.
 */
export type SurfaceSource = 'manual' | 'authored' | 'material' | 'object' | 'none';

export interface ResolvedSurface extends Surface {
  screenId: string | null;
  source: SurfaceSource;
}

const SLACK = 0.01;

/** The model's surfaces in file order, each object and material pair once. */
export function modelSurfaces(glb: Glb): Surface[] {
  const found = new Map<string, Surface & { min: number[]; max: number[]; noUv: boolean }>();
  for (const p of glb.prims) {
    const key = surfaceKey(p.object, p.material.name);
    let s = found.get(key);
    if (!s) {
      s = { object: p.object, material: p.material.name, triangles: 0, uv: 'fill', min: [Infinity, Infinity], max: [-Infinity, -Infinity], noUv: false };
      found.set(key, s);
    }
    s.triangles += Math.round((p.indices ? p.indices.length : p.positions.length / 3) / 3);
    if (!p.uvs) s.noUv = true;
    else
      for (let i = 0; i < p.uvs.length; i += 2)
        for (let k = 0; k < 2; k++) {
          s.min[k] = Math.min(s.min[k], p.uvs[i + k]);
          s.max[k] = Math.max(s.max[k], p.uvs[i + k]);
        }
  }
  return [...found.values()].map(({ min, max, noUv, ...s }) => {
    const uv: UvFit = noUv
      ? 'none'
      : min.some((v) => v < -SLACK) || max.some((v) => v > 1 + SLACK)
        ? 'outside'
        : max[0] - min[0] < 0.9 || max[1] - min[1] < 0.9
          ? 'partial'
          : 'fill';
    return { ...s, uv };
  });
}

export const surfaceKey = (object: string, material: string) => `${object}\n${material}`;

/**
 * A name as matching compares it: Blender's duplicate suffix (".001") and an "SCR" or
 * "Screen" prefix set off by a space, underscore, dash, dot or colon are dropped, then
 * case and everything but letters and digits are ignored.
 */
export function matchKey(name: string): string {
  return name
    .trim()
    .replace(/\.\d{3}$/, '')
    .replace(/^(scr|screen)[\s_:.-]+/i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/**
 * What each surface shows. A surface set by hand keeps that, unless its screen has been
 * deleted. Otherwise, while name matching is on, a material name matching a screen's name
 * wins over an object name matching one. Where two screens' names match the same, the
 * first screen in the list wins.
 */
export function resolveSurfaces(surfaces: Surface[], screens: Screen[], model: Pick<SetModel, 'matchNames' | 'surfaces'>): ResolvedSurface[] {
  const byName = new Map<string, string>();
  for (const s of screens) {
    const key = matchKey(s.name);
    if (key && !byName.has(key)) byName.set(key, s.id);
  }
  const ids = new Set(screens.map((s) => s.id));
  const manual = new Map((model.surfaces ?? []).map((a) => [surfaceKey(a.object, a.material), a]));
  const matching = model.matchNames !== false;
  return surfaces.map((s) => {
    const set = manual.get(surfaceKey(s.object, s.material));
    if (set && set.screenId === null) return { ...s, screenId: null, source: 'authored' };
    if (set && set.screenId && ids.has(set.screenId)) return { ...s, screenId: set.screenId, source: 'manual' };
    const byMaterial = matching ? byName.get(matchKey(s.material)) : undefined;
    if (byMaterial) return { ...s, screenId: byMaterial, source: 'material' };
    const byObject = matching ? byName.get(matchKey(s.object)) : undefined;
    if (byObject) return { ...s, screenId: byObject, source: 'object' };
    return { ...s, screenId: null, source: 'none' };
  });
}

/**
 * Set one surface by hand, or (with `undefined`) hand it back to name matching. Returns
 * the model's new list of hand-set surfaces.
 */
export function assignSurface(list: SurfaceAssignment[] | undefined, object: string, material: string, screenId: string | null | undefined): SurfaceAssignment[] {
  const rest = (list ?? []).filter((a) => a.object !== object || a.material !== material);
  return screenId === undefined ? rest : [...rest, { object, material, screenId }];
}

// Reading a large model takes a moment, and every view of it needs its surfaces, so the
// last one read is kept.
let cached: { data: string; glb: Glb | null; error: string | null; surfaces?: Surface[] } | null = null;

/** The model, read, or the reason it cannot be. Null while its data is still loading. */
export function readModel(model: SetModel | null): { glb: Glb | null; error: string | null } | null {
  if (!model?.data) return null;
  if (cached?.data !== model.data) {
    try {
      cached = { data: model.data, glb: readGlb(decodeBase64(model.data)), error: null };
    } catch (err) {
      cached = { data: model.data, glb: null, error: err instanceof Error ? err.message : 'The model could not be read.' };
    }
  }
  return { glb: cached.glb, error: cached.error };
}

/** The model's surfaces and what each shows. Empty without a readable model. */
export function projectSurfaces(model: SetModel | null, screens: Screen[]): ResolvedSurface[] {
  const glb = readModel(model)?.glb;
  if (!glb || !model || !cached) return [];
  cached.surfaces ??= modelSurfaces(glb);
  return resolveSurfaces(cached.surfaces, screens, model);
}

/** Screens whose pattern appears on the model, in screen order. */
export function screensOnModel(surfaces: ResolvedSurface[], screens: Screen[]): Screen[] {
  const on = new Set(surfaces.filter((s) => s.screenId && s.uv !== 'none').map((s) => s.screenId));
  return screens.filter((s) => on.has(s.id));
}

/** The viewer's surface list: each surface showing a screen whose pattern image is given. */
export function viewerSurfaces(surfaces: ResolvedSurface[], images: Record<string, string>): ViewerSurface[] {
  return surfaces.flatMap((s) => (s.screenId && images[s.screenId] && s.uv !== 'none' ? [{ object: s.object, material: s.material, image: images[s.screenId] }] : []));
}
