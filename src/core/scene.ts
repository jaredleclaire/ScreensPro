import type { ViewerScene } from '../viewer/viewer';
import { removedTiles, sizeMm } from './screen';
import type { Placement, Screen, SetModel, ViewCamera } from './types';

export const ORIGIN: Placement = { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0 };

/** Encoded size of a model in bytes. */
export const modelBytes = (model: SetModel) => Math.floor((model.data.length * 3) / 4) - (model.data.endsWith('==') ? 2 : model.data.endsWith('=') ? 1 : 0);

export function encodeBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/**
 * The 3D scene for a set of screens. A set model, once loaded, is shown on its own:
 * it already contains the screens, textured as its author intended. Without one, screens
 * that have a position are drawn as rectangles, and the rest are left out and counted.
 * `camera` is the project's default view; without one the viewer frames the scene.
 */
export function sceneFor(screens: Screen[], model: SetModel | null = null, camera?: ViewCamera): { scene: ViewerScene; unplaced: number } {
  const view = camera ? { camera } : {};
  if (model?.data) return { scene: { screens: [], model: model.data, ...view }, unplaced: 0 };
  const placed = screens.filter((s) => s.placement);
  return {
    unplaced: screens.length - placed.length,
    scene: {
      ...view,
      screens: placed.map((s) => {
        const p = s.placement!;
        const size = sizeMm(s);
        const holes = s.kind === 'led' ? removedTiles(s).map((t) => ({ x: t.col / s.cols, y: t.row / s.rows, w: 1 / s.cols, h: 1 / s.rows })) : [];
        return {
          name: s.name, color: s.color, w: size.width / 1000, h: size.height / 1000, x: p.x / 1000, y: p.y / 1000, z: p.z / 1000, rx: p.rotX, ry: p.rotY, rz: p.rotZ,
          ...(holes.length ? { holes } : {}),
        };
      }),
    },
  };
}
