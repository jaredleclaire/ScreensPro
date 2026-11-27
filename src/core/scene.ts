import type { ViewerScene } from '../viewer/viewer';
import type { SetModel, ViewCamera } from './types';

/** Encoded size of a model in bytes. */
export const modelBytes = (model: SetModel) => Math.floor((model.data.length * 3) / 4) - (model.data.endsWith('==') ? 2 : model.data.endsWith('=') ? 1 : 0);

export function encodeBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/**
 * The 3D scene for the project: its set model, once loaded, which already contains the
 * screens. Null until there is a model with data to show.
 * `camera` is the project's default view; without one the viewer frames the scene.
 */
export function sceneFor(model: SetModel | null, camera?: ViewCamera): ViewerScene | null {
  return model?.data ? { screens: [], model: model.data, ...(camera ? { camera } : {}) } : null;
}
