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
 * `view` is the project's default camera and background; without them the viewer frames
 * the scene on its own light grey.
 */
export function sceneFor(model: SetModel | null, view: { camera?: ViewCamera; background?: string } = {}): ViewerScene | null {
  if (!model?.data) return null;
  return { screens: [], model: model.data, ...(view.camera ? { camera: view.camera } : {}), ...(view.background ? { background: view.background } : {}) };
}

/** The 3D view settings a project's scenes use. */
export const projectView = (p: { camera?: ViewCamera; viewBackground?: string }) => ({ camera: p.camera, background: p.viewBackground });
